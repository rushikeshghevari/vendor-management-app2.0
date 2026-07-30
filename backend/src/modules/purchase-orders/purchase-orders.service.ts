import fs from 'node:fs/promises';
import path from 'node:path';
import type { HydratedDocument } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import { Requirement, RequirementStatus } from '@modules/requirements';
import { Quotation, QuotationStatus } from '@modules/quotations';
import { QuotationItem, type IQuotationItem } from '@modules/quotations/quotation-item.model';
import { Vendor, VendorStatus } from '@modules/vendors';
import { User } from '@modules/users';
import { Role as RoleModel } from '@modules/auth';
import { Role as RoleConstant } from '@shared/constants';
import { Company, Department } from '@modules/departments';
import { NotificationsService } from '@modules/notifications';
import { Grn } from '@modules/grn';
import { Invoice } from '@modules/invoices';
import { Payment } from '@modules/payments';
import {
  ActivityAction,
  ActivityLog,
  AuditAction,
  AuditLog,
  Counter,
  CounterKey,
  EntityType,
  LogStatus,
  RecordStatus,
  withOptionalTransaction,
} from '@shared/database';
import { File, FileType, StorageProvider } from '@shared/upload';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { env } from '@config/env';
import { pdfGenerator } from '@shared/pdf';
import {
  formatPurchaseOrderNumber,
  getIndianFinancialYear,
  CANCELLABLE_PURCHASE_ORDER_STATUSES,
} from './purchase-orders.constants';
import {
  PurchaseOrder,
  PurchaseOrderSendChannel,
  PurchaseOrderStatus,
  type IPurchaseOrder,
} from './purchase-orders.model';
import { PurchaseOrderItem, type IPurchaseOrderItem } from './purchase-order-item.model';
import type {
  PurchaseOrderActivityEntryDto,
  PurchaseOrderDetailDto,
  PurchaseOrderEligibilityDto,
  PurchaseOrderItemDto,
  PurchaseOrderListResponseDto,
  PurchaseOrderStatusCountsDto,
  PurchaseOrderSummaryDto,
  SendPurchaseOrderResultDto,
} from './purchase-orders.dto';
import type { PurchaseOrderListFilters } from './purchase-orders.types';
import type {
  CancelPurchaseOrderInput,
  CreatePurchaseOrderFromQuotationInput,
  SendPurchaseOrderInput,
  UpdatePurchaseOrderDraftInput,
} from './purchase-orders.validation';

/** IP/device captured for the audit trail — same shape as `modules/auth`'s own `RequestMeta`, kept local per the pattern `requirements.service.ts` already established. */
export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

type PopulatedRef = { _id: Types.ObjectId; name?: string; firstName?: string; lastName?: string; requirementNumber?: string; title?: string; quotationReferenceNumber?: string; companyName?: string };
type PopulatedPurchaseOrder = Omit<IPurchaseOrder, 'requirement' | 'quotation' | 'vendor' | 'department' | 'createdBy'> & {
  requirement: PopulatedRef;
  quotation: PopulatedRef;
  vendor: PopulatedRef;
  department: PopulatedRef;
  createdBy: PopulatedRef | null;
};

const DETAIL_POPULATE = [
  { path: 'requirement', select: 'requirementNumber title' },
  { path: 'quotation', select: 'quotationReferenceNumber' },
  { path: 'vendor', select: 'companyName' },
  { path: 'department', select: 'name' },
  { path: 'createdBy', select: 'firstName lastName' },
] as const;

function toDecimalNumber(value: Types.Decimal128 | null | undefined): number {
  return value ? Number(value.toString()) : 0;
}

function joinAddress(parts: (string | null | undefined)[]): string {
  return parts.filter((part) => Boolean(part && part.trim())).join(', ');
}

function toItemDto(item: IPurchaseOrderItem): PurchaseOrderItemDto {
  return {
    id: item._id.toString(),
    itemName: item.itemName,
    quantity: item.quantity,
    unit: item.unit,
    unitPrice: toDecimalNumber(item.unitPrice),
    discountPercent: item.discountPercent,
    gstRate: item.gstRate,
    gstAmount: toDecimalNumber(item.gstAmount),
    totalPrice: toDecimalNumber(item.totalPrice),
  };
}

function toSummaryDto(doc: PopulatedPurchaseOrder): PurchaseOrderSummaryDto {
  return {
    id: doc._id.toString(),
    poNumber: doc.poNumber,
    financialYear: doc.financialYear,
    poDate: doc.poDate,
    requirement: {
      id: doc.requirement._id.toString(),
      requirementNumber: doc.requirement.requirementNumber ?? '',
      title: doc.requirement.title ?? '',
    },
    quotation: {
      id: doc.quotation._id.toString(),
      quotationReferenceNumber: doc.quotation.quotationReferenceNumber ?? null,
    },
    vendor: { id: doc.vendor._id.toString(), companyName: doc.vendor.companyName ?? '' },
    department: { id: doc.department._id.toString(), name: doc.department.name ?? '' },
    totalAmount: toDecimalNumber(doc.totalAmount),
    currency: doc.currency,
    status: doc.status,
    createdBy: doc.createdBy
      ? { id: doc.createdBy._id.toString(), firstName: doc.createdBy.firstName ?? '', lastName: doc.createdBy.lastName ?? '' }
      : null,
    createdAt: doc.createdAt,
  };
}

/**
 * Purchase Orders module — core business logic.
 *
 * A `PurchaseOrder` is never created by hand — it only ever comes from
 * `createFromQuotation`, which auto-copies vendor/items/pricing/terms off
 * an already-FINALIZED `Quotation` ("Purchase Order must NEVER be created
 * manually"). Every reference it stores (requirement/quotation/vendor) is
 * permanent — nothing here ever reassigns them. Once `submit()` moves a PO
 * out of DRAFT it is read-only forever: `update()` explicitly refuses any
 * status other than DRAFT, so "no edit after submit" is enforced in one
 * place rather than scattered checks. The only way to correct a submitted
 * PO is `cancel()` — a fresh PO with a new number must be created instead.
 *
 * Downstream modules (GRN/Invoice/Payment) reference a `PurchaseOrder`/
 * `PurchaseOrderItem` by id only (`purchaseOrder`/`purchaseOrderItem`
 * fields on their own models) — never copy `poNumber`, `vendorSnapshot`,
 * or `totalAmount` onto their own documents; populate this module's own
 * data when displaying it instead. Before creating any GRN/Invoice/Payment
 * against a PO, those services must check its current `status` themselves
 * (`import { PurchaseOrder, PurchaseOrderStatus } from '@modules/purchase-orders'`,
 * same pattern this module uses to read `Quotation`/`Vendor` directly) and
 * refuse a CANCELLED one — this module has no downstream awareness of its
 * own and can't enforce that centrally.
 *
 * `getActivity()`'s timeline is the shared, append-only `ActivityLog`
 * collection, filtered to `entityType: PurchaseOrder, entityId: <this PO>`
 * — any future module extends the same timeline for free by writing its
 * own entries with that same `(entityType, entityId)` pair when it acts on
 * a PO (e.g. GRN recorded, Invoice submitted, Payment completed), with no
 * change needed here.
 */
export class PurchaseOrdersService {
  private readonly notificationsService = new NotificationsService();

  // ---- Eligibility ---------------------------------------------------

  /**
   * "Otherwise disable the Create Purchase Order button." Centralizes every
   * creation precondition server-side so the mobile Quotation Details
   * screen can gate its own button off one call instead of re-deriving the
   * same business rules client-side.
   */
  async checkEligibility(actorId: string, quotationId: string): Promise<PurchaseOrderEligibilityDto> {
    const quotation = await Quotation.findOne({ _id: quotationId, isDeleted: false }).exec();
    if (!quotation) {
      return { eligible: false, reason: 'Quotation not found', existingPurchaseOrderId: null };
    }

    // A DRAFT purchase order stays private to its creator — someone else's
    // draft must never surface here as "already exists," or this endpoint
    // would leak its existence to a caller who isn't allowed to see it.
    const existing = await PurchaseOrder.findOne({
      quotation: quotation._id,
      status: { $ne: PurchaseOrderStatus.Cancelled },
      isDeleted: false,
      ...this.draftVisibilityFilter(actorId),
    })
      .select('_id')
      .exec();
    if (existing) {
      return {
        eligible: false,
        reason: 'Purchase order has already been created for this Finalized Quotation.',
        existingPurchaseOrderId: existing._id.toString(),
      };
    }

    if (quotation.status !== QuotationStatus.Finalized) {
      return { eligible: false, reason: 'Quotation must be Finalized first', existingPurchaseOrderId: null };
    }

    const requirement = await Requirement.findOne({ _id: quotation.requirement, isDeleted: false }).exec();
    if (!requirement || requirement.status !== RequirementStatus.Approved) {
      return { eligible: false, reason: 'Requirement must be Approved', existingPurchaseOrderId: null };
    }

    if (!quotation.vendor) {
      return { eligible: false, reason: 'This quotation has no linked vendor', existingPurchaseOrderId: null };
    }
    const vendor = await Vendor.findOne({ _id: quotation.vendor, isDeleted: false }).exec();
    if (!vendor || vendor.status !== VendorStatus.Active) {
      return { eligible: false, reason: 'Vendor must be Active', existingPurchaseOrderId: null };
    }

    return { eligible: true, reason: null, existingPurchaseOrderId: null };
  }

  // ---- Create from finalized quotation --------------------------------

  async createFromQuotation(
    actorId: string,
    quotationId: string,
    input: CreatePurchaseOrderFromQuotationInput,
    meta: RequestMeta = {},
  ): Promise<PurchaseOrderDetailDto> {
    const quotation = await Quotation.findOne({ _id: quotationId, isDeleted: false }).exec();
    if (!quotation) {
      throw ApiError.notFound('Quotation not found');
    }
    if (quotation.status !== QuotationStatus.Finalized) {
      throw ApiError.badRequest('A purchase order can only be created from a Finalized quotation');
    }

    const requirement = await Requirement.findOne({ _id: quotation.requirement, isDeleted: false }).exec();
    if (!requirement) {
      throw ApiError.notFound('Requirement not found');
    }
    if (requirement.status !== RequirementStatus.Approved) {
      throw ApiError.badRequest('The requirement must be Approved to raise a purchase order');
    }
    if (requirement.requestedBy.toString() !== actorId) {
      throw ApiError.forbidden('Only the requester can raise a purchase order for this requirement');
    }

    if (!quotation.vendor) {
      throw ApiError.badRequest('This quotation has no linked vendor');
    }
    const vendor = await Vendor.findOne({ _id: quotation.vendor, isDeleted: false }).exec();
    if (!vendor) {
      throw ApiError.notFound('Vendor not found');
    }
    if (vendor.status !== VendorStatus.Active) {
      throw ApiError.badRequest('The vendor must be Active to raise a purchase order');
    }

    const existing = await PurchaseOrder.findOne({
      quotation: quotation._id,
      status: { $ne: PurchaseOrderStatus.Cancelled },
      isDeleted: false,
    }).exec();
    if (existing) {
      throw ApiError.conflict('Purchase order has already been created for this Finalized Quotation.');
    }

    const items = await QuotationItem.find({ quotation: quotation._id, isDeleted: false }).exec();
    if (items.length === 0) {
      throw ApiError.badRequest('This quotation has no items to copy onto a purchase order');
    }

    const now = new Date();
    const year = now.getFullYear();
    const seq = await Counter.getNextSequence(CounterKey.PurchaseOrder, year);
    const poNumber = formatPurchaseOrderNumber(year, seq);
    const financialYear = getIndianFinancialYear(now);

    const deliveryTerms = quotation.deliveryTimelineDays
      ? `Delivery within ${quotation.deliveryTimelineDays} day(s) of order`
      : null;

    // `_id` is generated up front so `itemPayloads` can be built once and
    // reused by both the transactional and fallback write paths below,
    // instead of only being knowable after `PurchaseOrder.create()` returns.
    const purchaseOrderId = new Types.ObjectId();
    const poPayload = {
      _id: purchaseOrderId,
      poNumber,
      financialYear,
      poDate: now,
      quotation: quotation._id,
      requirement: requirement._id,
      vendor: vendor._id,
      vendorSnapshot: {
        companyName: vendor.companyName,
        address: joinAddress([vendor.address, vendor.city, vendor.state, vendor.pincode, vendor.country]),
        gstin: vendor.gstin,
        contactPerson: vendor.contactPerson,
        phone: vendor.mobileNumber,
        email: vendor.email,
      },
      company: requirement.company,
      branch: requirement.branch,
      department: requirement.department,
      totalAmount: quotation.totalAmount,
      currency: quotation.currency,
      status: PurchaseOrderStatus.Draft,
      deliveryAddress: input.deliveryAddress ?? vendor.address ?? null,
      expectedDeliveryDate: input.expectedDeliveryDate ?? null,
      deliveryTerms,
      paymentTerms: quotation.paymentTerms,
      termsAndConditions: quotation.quotationRemarks,
      createdBy: actorId,
    };
    const itemPayloads = items.map((item: HydratedDocument<IQuotationItem>) => ({
      purchaseOrder: purchaseOrderId,
      quotationItem: item._id,
      requirementItem: item.requirementItem,
      itemName: item.itemName,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent,
      gstRate: item.taxRate,
      gstAmount: item.taxAmount,
      totalPrice: item.totalPrice,
      createdBy: actorId,
    }));

    const purchaseOrder = await this.createPurchaseOrderWithItems(poPayload, itemPayloads);

    await this.audit(AuditAction.Create, purchaseOrder._id, actorId, [], meta);
    await this.recordActivity(purchaseOrder._id, actorId, 'created this purchase order from the finalized quotation');

    return this.getById(actorId, purchaseOrder._id.toString());
  }

  /**
   * "No partial data should be left behind" — the `PurchaseOrder` and its
   * `PurchaseOrderItem`s are written together via `withOptionalTransaction`
   * (see `shared/database/transaction.helper.ts` for the full rationale):
   * a real transaction when the deployment supports one, a sequential
   * fallback with a compensating delete otherwise, so an orphaned
   * purchase-order-with-no-items is never left behind either way.
   */
  private async createPurchaseOrderWithItems(
    poPayload: Record<string, unknown> & { _id: Types.ObjectId },
    itemPayloads: Record<string, unknown>[],
  ): Promise<HydratedDocument<IPurchaseOrder>> {
    return withOptionalTransaction(async (session) => {
      const options = session ? { session } : {};
      const [doc] = await PurchaseOrder.create([poPayload], options);
      if (!doc) {
        throw new Error('Failed to create purchase order');
      }
      try {
        await PurchaseOrderItem.insertMany(itemPayloads, options);
      } catch (error) {
        if (!session) {
          // No real transaction was active, so nothing was rolled back
          // automatically — clean up the orphaned parent ourselves.
          await PurchaseOrder.deleteOne({ _id: doc._id }).catch(() => undefined);
        }
        throw error;
      }
      return doc;
    });
  }

  // ---- Draft edit (DRAFT only) -----------------------------------------

  /**
   * DRAFT-only, and only the fields `updatePurchaseOrderDraftSchema`
   * allows — vendor/items/pricing/references are never editable, not even
   * pre-submission, since they're always the finalized quotation's own
   * auto-copied data ("Department User should not manually re-enter these
   * details").
   */
  async update(actorId: string, id: string, input: UpdatePurchaseOrderDraftInput, meta: RequestMeta = {}): Promise<PurchaseOrderDetailDto> {
    const doc = await PurchaseOrder.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Purchase order not found');
    }
    if (doc.status !== PurchaseOrderStatus.Draft) {
      throw ApiError.badRequest('Only a draft purchase order can be edited');
    }
    if (doc.createdBy?.toString() !== actorId) {
      throw ApiError.forbidden('Only the creator can edit this purchase order');
    }

    if (input.deliveryAddress !== undefined) doc.deliveryAddress = input.deliveryAddress;
    if (input.expectedDeliveryDate !== undefined) doc.expectedDeliveryDate = input.expectedDeliveryDate;
    if (input.deliveryTerms !== undefined) doc.deliveryTerms = input.deliveryTerms;
    if (input.paymentTerms !== undefined) doc.paymentTerms = input.paymentTerms;
    if (input.termsAndConditions !== undefined) doc.termsAndConditions = input.termsAndConditions;
    if (input.poRemarks !== undefined) doc.poRemarks = input.poRemarks;

    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Update, doc._id, actorId, [], meta);
    await this.recordActivity(doc._id, actorId, 'updated the purchase order details');

    return this.getById(actorId, id);
  }

  // ---- Submit (lock) ----------------------------------------------------

  /**
   * "Once the Department User clicks Submit, immediately Lock the Purchase
   * Order." DRAFT -> SUBMITTED, sets `submittedAt`, and from this point
   * `update()` refuses every further edit — permanently, not just until
   * some later approval, since this module has no approval step of its
   * own. Notifies Department HOD (whoever actually approved this specific
   * requirement — `requirement.hodApproval.user`), every active Director1/
   * Director2/CEO, and every active Accounts/Payment user, mirroring
   * `NotificationsService.notifyDirectorsQuotationSubmitted`'s own
   * role-broadcast fallback.
   *
   * A double-click, or two tabs submitting the same draft at once, must
   * fire notifications exactly once — so the DRAFT -> SUBMITTED transition
   * itself is the concurrency guard: `findOneAndUpdate` with `status: DRAFT`
   * in its filter is a single atomic MongoDB operation, and only the
   * request that actually flips it can ever get a non-null `doc` back. The
   * loser sees a 409, not a silent no-op or a second round of
   * notifications/emails.
   */
  async submit(actorId: string, id: string, meta: RequestMeta = {}): Promise<PurchaseOrderDetailDto> {
    const existing = await PurchaseOrder.findOne({ _id: id, isDeleted: false }).select('status createdBy').exec();
    if (!existing) {
      throw ApiError.notFound('Purchase order not found');
    }
    if (existing.createdBy?.toString() !== actorId) {
      throw ApiError.forbidden('Only the creator can submit this purchase order');
    }
    if (existing.status !== PurchaseOrderStatus.Draft) {
      throw ApiError.badRequest('Only a draft purchase order can be submitted');
    }

    const doc = await PurchaseOrder.findOneAndUpdate(
      { _id: id, isDeleted: false, status: PurchaseOrderStatus.Draft },
      {
        $set: {
          status: PurchaseOrderStatus.Submitted,
          submittedAt: new Date(),
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!doc) {
      throw ApiError.conflict('This purchase order was already submitted');
    }

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: PurchaseOrderStatus.Draft, newValue: PurchaseOrderStatus.Submitted },
    ], meta);
    await this.recordActivity(doc._id, actorId, 'submitted this purchase order — now locked');

    await this.notifySubmission(doc, actorId);

    return this.getById(actorId, id);
  }

  private async notifySubmission(doc: HydratedDocument<IPurchaseOrder>, actorId: string): Promise<void> {
    const [requirement, vendor, department, actor] = await Promise.all([
      Requirement.findById(doc.requirement).select('hodApproval title').exec(),
      Vendor.findById(doc.vendor).select('companyName').exec(),
      Department.findById(doc.department).select('name').exec(),
      User.findById(actorId).select('firstName lastName').exec(),
    ]);

    const roles = await RoleModel.find({
      code: { $in: [RoleConstant.Director1, RoleConstant.Director2, RoleConstant.Ceo, RoleConstant.AccountsDepartment, RoleConstant.PaymentDepartment] },
    }).exec();
    const roleUsers = await User.find({
      role: { $in: roles.map((r) => r._id) },
      isDeleted: false,
      status: RecordStatus.Active,
    })
      .select('_id')
      .exec();

    const recipientIds = new Set<string>(roleUsers.map((u) => u._id.toString()));
    if (requirement?.hodApproval?.user) {
      recipientIds.add(requirement.hodApproval.user.toString());
    }

    const templateData = {
      poNumber: doc.poNumber,
      departmentName: department?.name ?? '',
      vendorName: vendor?.companyName ?? '',
      createdByName: actor ? `${actor.firstName} ${actor.lastName}`.trim() : 'Someone',
      totalAmount: `${doc.currency} ${toDecimalNumber(doc.totalAmount).toFixed(2)}`,
      poDate: doc.poDate.toLocaleDateString('en-IN'),
    };

    for (const recipientId of recipientIds) {
      try {
        await this.notificationsService.notifyPurchaseOrderCreated(recipientId, doc._id.toString(), templateData);
      } catch (error) {
        logger.error('Failed to notify purchase order recipient', { recipientId, purchaseOrderId: doc._id.toString(), error });
      }
    }
  }

  // ---- Send to vendor ----------------------------------------------------

  /**
   * Generates the official PO PDF (once per call — a resend regenerates
   * it) and delivers it over every requested channel: `EMAIL` attaches it
   * directly via SMTP; `WHATSAPP` has no server-side API integration (see
   * PROJECT notes), so this instead returns a `wa.me` deep link with the
   * vendor message pre-filled and a public download link to the PDF, which
   * the Department User's own device opens and sends. Either way `status`
   * moves to SENT_TO_VENDOR and stays there — sending again (e.g. the
   * other channel) is allowed and just updates `sentVia`/`sentAt` again.
   *
   * The first send (SUBMITTED -> SENT_TO_VENDOR) uses the same atomic
   * `findOneAndUpdate` compare-and-swap `submit()` does, so a double-tap on
   * "Send" can't fire the vendor email twice — only the request that wins
   * the status transition proceeds to generate the PDF and actually send
   * anything. A deliberate *resend* (already SENT_TO_VENDOR) has no such
   * guard, since re-sending is an intentional, repeatable action rather
   * than a one-time transition to gate on.
   */
  async sendToVendor(actorId: string, id: string, input: SendPurchaseOrderInput, meta: RequestMeta = {}): Promise<SendPurchaseOrderResultDto> {
    const existing = await PurchaseOrder.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('Purchase order not found');
    }
    if (existing.status !== PurchaseOrderStatus.Submitted && existing.status !== PurchaseOrderStatus.SentToVendor) {
      throw ApiError.badRequest('Only a submitted purchase order can be sent to the vendor');
    }
    if (existing.createdBy?.toString() !== actorId) {
      throw ApiError.forbidden('Only the creator can send this purchase order');
    }

    let doc: HydratedDocument<IPurchaseOrder>;
    if (existing.status === PurchaseOrderStatus.Submitted) {
      const claimed = await PurchaseOrder.findOneAndUpdate(
        { _id: id, isDeleted: false, status: PurchaseOrderStatus.Submitted },
        { $set: { status: PurchaseOrderStatus.SentToVendor, updatedBy: new Types.ObjectId(actorId) } },
        { new: true },
      ).exec();
      if (!claimed) {
        throw ApiError.conflict('This purchase order is already being sent');
      }
      doc = claimed;
    } else {
      doc = existing;
    }

    const pdfUrl = await this.generateAndStorePdf(doc, actorId);

    let whatsappShareLink: string | null = null;
    if (input.channels.includes(PurchaseOrderSendChannel.Email)) {
      const subject = `Purchase Order ${doc.poNumber}`;
      const html = `<p>Dear ${doc.vendorSnapshot.companyName},</p><p>Please find attached Purchase Order <strong>${doc.poNumber}</strong>.</p><p>Kindly review the Purchase Order.</p><p>Thank You.</p>`;
      const filePath = path.resolve(process.cwd(), env.UPLOAD_PATH, 'purchase-orders', `${doc.poNumber}.pdf`);
      const result = await this.notificationsService.sendExternalEmail(doc.vendorSnapshot.email, subject, html, [
        { filename: `${doc.poNumber}.pdf`, path: filePath },
      ]);
      if (!result.sent) {
        logger.warn('Purchase order email not sent', { purchaseOrderId: id, reason: result.reason });
      }
    }
    if (input.channels.includes(PurchaseOrderSendChannel.Whatsapp)) {
      const message = [
        'Dear Vendor,',
        '',
        'Please find the attached Purchase Order.',
        '',
        `Purchase Order Number: ${doc.poNumber}`,
        `Download: ${pdfUrl}`,
        '',
        'Kindly review the Purchase Order.',
        '',
        'Thank You.',
      ].join('\n');
      const digits = doc.vendorSnapshot.phone.replace(/\D/g, '');
      const waNumber = digits.length === 10 ? `91${digits}` : digits;
      whatsappShareLink = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
    }

    // `existing.status` (captured before the atomic claim above may have
    // already flipped `doc.status` to SENT_TO_VENDOR) is the real
    // pre-transition value the audit trail needs — using `doc.status` here
    // would wrongly log SENT_TO_VENDOR -> SENT_TO_VENDOR for a first send.
    const previousStatus = existing.status;
    doc.status = PurchaseOrderStatus.SentToVendor;
    doc.sentAt = new Date();
    doc.sentVia = Array.from(new Set([...doc.sentVia, ...input.channels]));
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Update, doc._id, actorId, [
      { field: 'status', oldValue: previousStatus, newValue: doc.status },
      { field: 'sentVia', oldValue: null, newValue: input.channels.join(',') },
    ], meta);
    await this.recordActivity(doc._id, actorId, `sent this purchase order to the vendor via ${input.channels.join(', ')}`);

    try {
      await this.notificationsService.notifyPurchaseOrderSentToVendor(
        actorId,
        doc._id.toString(),
        doc.poNumber,
        doc.vendorSnapshot.companyName,
        input.channels.join(', '),
      );
    } catch (error) {
      logger.error('Failed to send "purchase order sent" confirmation', { purchaseOrderId: id, error });
    }

    return {
      status: doc.status,
      sentVia: doc.sentVia,
      sentAt: doc.sentAt,
      whatsappShareLink,
    };
  }

  private async generateAndStorePdf(doc: HydratedDocument<IPurchaseOrder>, actorId: string): Promise<string> {
    const [items, company] = await Promise.all([
      PurchaseOrderItem.find({ purchaseOrder: doc._id, isDeleted: false }).exec(),
      Company.findById(doc.company).exec(),
    ]);
    const department = await Department.findById(doc.department).select('name').exec();

    const pdfBuffer = await pdfGenerator.generatePurchaseOrder({
      poNumber: doc.poNumber,
      poDate: doc.poDate,
      companyName: company?.name ?? 'Company',
      companyAddress: joinAddress([
        company?.address?.line1,
        company?.address?.line2,
        company?.address?.city,
        company?.address?.state,
        company?.address?.pincode,
      ]),
      companyGstin: company?.gstin ?? null,
      companyPhone: company?.phone ?? null,
      companyEmail: company?.email ?? null,
      departmentName: department?.name ?? '',
      vendorName: doc.vendorSnapshot.companyName,
      vendorAddress: doc.vendorSnapshot.address,
      vendorGstin: doc.vendorSnapshot.gstin,
      vendorContactPerson: doc.vendorSnapshot.contactPerson,
      vendorPhone: doc.vendorSnapshot.phone,
      vendorEmail: doc.vendorSnapshot.email,
      items: items.map((item) => ({
        itemName: item.itemName,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: toDecimalNumber(item.unitPrice),
        discountPercent: item.discountPercent,
        gstRate: item.gstRate,
        totalPrice: toDecimalNumber(item.totalPrice),
      })),
      totalAmount: toDecimalNumber(doc.totalAmount),
      currency: doc.currency,
      deliveryTerms: doc.deliveryTerms,
      paymentTerms: doc.paymentTerms,
      termsAndConditions: doc.termsAndConditions,
      expectedDeliveryDate: doc.expectedDeliveryDate,
    });

    const dir = path.resolve(process.cwd(), env.UPLOAD_PATH, 'purchase-orders');
    await fs.mkdir(dir, { recursive: true });
    const fileName = `${doc.poNumber}.pdf`;
    await fs.writeFile(path.join(dir, fileName), pdfBuffer);

    const storageUrl = `purchase-orders/${fileName}`;
    const fileDoc = await File.findOneAndUpdate(
      { entityType: EntityType.PurchaseOrder, entityId: doc._id, isDeleted: false },
      {
        entityType: EntityType.PurchaseOrder,
        entityId: doc._id,
        fileType: FileType.PdfExport,
        originalName: fileName,
        storedName: fileName,
        mimeType: 'application/pdf',
        fileSize: pdfBuffer.length,
        storageProvider: StorageProvider.Local,
        storageUrl,
        uploadedBy: actorId,
      },
      { new: true, upsert: true },
    ).exec();

    doc.pdfFile = fileDoc._id;

    return `${env.APP_URL}/uploads/${storageUrl}`;
  }

  // ---- Cancel -------------------------------------------------------------

  /**
   * "Editing is NOT allowed. If correction is required, Department User can
   * only Cancel Purchase Order." Never deletes — "Cancelled Purchase Order
   * remains in history." A fresh PO (new number) must be raised separately
   * via `createFromQuotation`, which `checkEligibility`/the uniqueness
   * check here both allow once the old one is CANCELLED.
   *
   * Two independent restrictions, both checked before anything is written:
   * `CANCELLABLE_PURCHASE_ORDER_STATUSES` (DRAFT/SUBMITTED only — never
   * once SENT_TO_VENDOR) and no existing GRN/Invoice/Payment against this
   * PO (a downstream process already depending on it makes cancellation
   * unsafe regardless of the PO's own status). Only the creating Department
   * User may ever reach this — enforced twice: `purchase-orders:cancel` is
   * granted to no other role at all (see `seedConstants.ts`'s
   * `ROLE_PERMISSION_MAP`), and the `createdBy` check below is the second,
   * defense-in-depth layer.
   *
   * The actual status flip is an atomic `findOneAndUpdate` compare-and-swap
   * on `status`, the same pattern `submit()`/`sendToVendor()` use — a
   * double-tap on "Cancel" (or a cancel racing a concurrent submit) can
   * only ever succeed once.
   */
  async cancel(actorId: string, id: string, input: CancelPurchaseOrderInput, meta: RequestMeta = {}): Promise<PurchaseOrderDetailDto> {
    const existing = await PurchaseOrder.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('Purchase order not found');
    }
    if (existing.createdBy?.toString() !== actorId) {
      throw ApiError.forbidden('Only the creator can cancel this purchase order');
    }
    if (!(CANCELLABLE_PURCHASE_ORDER_STATUSES as readonly string[]).includes(existing.status)) {
      throw ApiError.badRequest(
        existing.status === PurchaseOrderStatus.SentToVendor
          ? 'This purchase order has already been sent to the vendor and can no longer be cancelled'
          : `A purchase order in ${existing.status} status cannot be cancelled`,
      );
    }

    const [hasGrn, hasInvoice, hasPayment] = await Promise.all([
      Grn.exists({ purchaseOrder: existing._id, isDeleted: false }),
      Invoice.exists({ purchaseOrder: existing._id, isDeleted: false }),
      Payment.exists({ purchaseOrder: existing._id, isDeleted: false }),
    ]);
    if (hasGrn || hasInvoice || hasPayment) {
      throw ApiError.badRequest(
        'This purchase order already has a GRN, Invoice, or Payment recorded against it and can no longer be cancelled',
      );
    }

    const previousStatus = existing.status;
    const cancelFilter: QueryFilter<IPurchaseOrder> = {
      _id: id,
      isDeleted: false,
      status: { $in: CANCELLABLE_PURCHASE_ORDER_STATUSES as readonly PurchaseOrderStatus[] },
    };
    const doc = await PurchaseOrder.findOneAndUpdate(
      cancelFilter,
      {
        $set: {
          status: PurchaseOrderStatus.Cancelled,
          cancelledAt: new Date(),
          cancelledBy: new Types.ObjectId(actorId),
          cancelReason: input.reason,
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!doc) {
      throw ApiError.conflict('This purchase order can no longer be cancelled');
    }

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: previousStatus, newValue: PurchaseOrderStatus.Cancelled },
      { field: 'cancelReason', oldValue: null, newValue: input.reason },
    ], meta);
    await this.recordActivity(doc._id, actorId, `cancelled this purchase order: ${input.reason}`);

    return this.getById(actorId, id);
  }

  // ---- List / detail / activity -------------------------------------------

  /**
   * "DRAFT should remain private to the Department User" — a DRAFT purchase
   * order is invisible to everyone except its own creator; every other
   * status (SUBMITTED onward) is visible to anyone with `purchase-orders:read`
   * (every role). Applied identically to `list`, `getStatusCounts`,
   * `getById`, and `getActivity` so nothing — not even a dashboard count —
   * leaks the existence of someone else's draft.
   */
  private draftVisibilityFilter(actorId: string): QueryFilter<IPurchaseOrder> {
    return {
      $or: [{ status: { $ne: PurchaseOrderStatus.Draft } }, { createdBy: new Types.ObjectId(actorId) }],
    };
  }

  async list(actorId: string, filters: PurchaseOrderListFilters): Promise<PurchaseOrderListResponseDto> {
    const filter: QueryFilter<IPurchaseOrder> = { isDeleted: false, ...this.draftVisibilityFilter(actorId) };
    if (filters.status) filter.status = filters.status;
    if (filters.department) filter.department = filters.department;
    if (filters.vendor) filter.vendor = filters.vendor;
    if (filters.requirement) filter.requirement = filters.requirement;

    const skip = getSkip(filters.page, filters.limit);
    const sortField = filters.sortBy ?? 'createdAt';
    const sortDirection = filters.sortOrder === 'asc' ? 1 : -1;

    const [docs, totalItems, counts] = await Promise.all([
      PurchaseOrder.find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .populate(DETAIL_POPULATE as never)
        .exec(),
      PurchaseOrder.countDocuments(filter).exec(),
      this.getStatusCounts(actorId),
    ]);

    return {
      items: (docs as unknown as PopulatedPurchaseOrder[]).map(toSummaryDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
      counts,
    };
  }

  private async getStatusCounts(actorId: string): Promise<PurchaseOrderStatusCountsDto> {
    const grouped = await PurchaseOrder.aggregate<{ _id: PurchaseOrderStatus; count: number }>([
      { $match: { isDeleted: false, ...this.draftVisibilityFilter(actorId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const byStatus = new Map(grouped.map((entry) => [entry._id, entry.count]));

    return {
      total: grouped.reduce((sum, entry) => sum + entry.count, 0),
      draft: byStatus.get(PurchaseOrderStatus.Draft) ?? 0,
      submitted: byStatus.get(PurchaseOrderStatus.Submitted) ?? 0,
      sentToVendor: byStatus.get(PurchaseOrderStatus.SentToVendor) ?? 0,
      vendorAccepted: byStatus.get(PurchaseOrderStatus.VendorAccepted) ?? 0,
      vendorRejected: byStatus.get(PurchaseOrderStatus.VendorRejected) ?? 0,
      cancelled: byStatus.get(PurchaseOrderStatus.Cancelled) ?? 0,
    };
  }

  async getById(actorId: string, id: string): Promise<PurchaseOrderDetailDto> {
    const doc = await PurchaseOrder.findOne({ _id: id, isDeleted: false, ...this.draftVisibilityFilter(actorId) })
      .populate(DETAIL_POPULATE as never)
      .exec();
    if (!doc) {
      throw ApiError.notFound('Purchase order not found');
    }
    const [items, pdfFile] = await Promise.all([
      PurchaseOrderItem.find({ purchaseOrder: doc._id, isDeleted: false }).exec(),
      doc.pdfFile ? File.findById(doc.pdfFile).exec() : Promise.resolve(null),
    ]);
    const populated = doc as unknown as PopulatedPurchaseOrder;

    return {
      ...toSummaryDto(populated),
      vendorSnapshot: doc.vendorSnapshot,
      items: items.map(toItemDto),
      deliveryAddress: doc.deliveryAddress,
      expectedDeliveryDate: doc.expectedDeliveryDate,
      deliveryTerms: doc.deliveryTerms,
      paymentTerms: doc.paymentTerms,
      termsAndConditions: doc.termsAndConditions,
      poRemarks: doc.poRemarks,
      submittedAt: doc.submittedAt,
      sentAt: doc.sentAt,
      sentVia: doc.sentVia,
      pdfUrl: pdfFile ? `${env.APP_URL}/uploads/${pdfFile.storageUrl}` : null,
      cancelledAt: doc.cancelledAt,
      cancelReason: doc.cancelReason,
      updatedAt: doc.updatedAt,
    };
  }

  async getActivity(actorId: string, id: string): Promise<PurchaseOrderActivityEntryDto[]> {
    const exists = await PurchaseOrder.exists({ _id: id, isDeleted: false, ...this.draftVisibilityFilter(actorId) });
    if (!exists) {
      throw ApiError.notFound('Purchase order not found');
    }
    const entries = await ActivityLog.find({ entityType: EntityType.PurchaseOrder, entityId: id, isDeleted: false })
      .sort({ createdAt: -1 })
      .exec();
    return entries.map((entry) => ({ id: entry._id.toString(), description: entry.description, createdAt: entry.createdAt }));
  }

  // ---- Shared audit/activity helpers --------------------------------------

  /** "Store: User, Role, Department, Date, Time, IP Address" — `AuditLog` already carries user/role/timestamp/IP; `changes`/`entityId` resolve to the purchase order (and, transitively, its `department`) on read. */
  private async audit(
    action: AuditAction,
    entityId: Types.ObjectId,
    actorId: string,
    changes: { field: string; oldValue: unknown; newValue: unknown }[],
    meta: RequestMeta,
  ): Promise<void> {
    const actor = await User.findById(actorId).select('role').exec();
    const role = actor ? await RoleModel.findById(actor.role).select('code').exec() : null;
    await AuditLog.create({
      entityType: EntityType.PurchaseOrder,
      entityId,
      action,
      changes,
      performedBy: actorId,
      performedByRoleCode: role?.code ?? null,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      status: LogStatus.Success,
    });
  }

  private async recordActivity(purchaseOrderId: Types.ObjectId, actorId: string, suffix: string): Promise<void> {
    try {
      const actor = await User.findById(actorId).select('firstName lastName').exec();
      const name = actor ? `${actor.firstName} ${actor.lastName}` : 'Someone';
      await ActivityLog.create({
        entityType: EntityType.PurchaseOrder,
        entityId: purchaseOrderId,
        action: ActivityAction.StatusChanged,
        description: `${name} ${suffix}`,
        performedBy: actorId,
        status: LogStatus.Success,
      });
    } catch (error) {
      logger.error('Failed to record purchase order activity', { purchaseOrderId: purchaseOrderId.toString(), error });
    }
  }
}
