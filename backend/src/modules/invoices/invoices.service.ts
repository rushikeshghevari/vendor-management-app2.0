import type { HydratedDocument } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import { Grn, GrnStatus, type IGrn } from '@modules/grn';
import { PurchaseOrder, PurchaseOrderItem, PurchaseOrderStatus } from '@modules/purchase-orders';
import { User } from '@modules/users';
import { Role as RoleModel } from '@modules/auth';
import { Role as RoleConstant } from '@shared/constants';
import { NotificationsService } from '@modules/notifications';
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
} from '@shared/database';
import { buildPaginationMeta, getSkip, toDecimal128 } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { formatInvoiceNumber } from './invoices.constants';
import { Invoice, InvoiceStatus, type IInvoice, type IInvoiceItem } from './invoices.model';
import type {
  InvoiceActivityEntryDto,
  InvoiceDetailDto,
  InvoiceEligibilityDto,
  InvoiceEligibilityItemDto,
  InvoiceItemDto,
  InvoiceListResponseDto,
  InvoiceStatusCountsDto,
  InvoiceSummaryDto,
} from './invoices.dto';
import type { InvoiceListFilters } from './invoices.types';
import type { CreateInvoiceInput, RejectInvoiceInput, VerifyInvoiceInput } from './invoices.validation';

/** IP/device captured for the audit trail — same local shape used by every other module's own service. */
export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

type PopulatedRef = { _id: Types.ObjectId; poNumber?: string; grnNumber?: string; companyName?: string; name?: string; firstName?: string; lastName?: string };
type PopulatedInvoice = Omit<IInvoice, 'purchaseOrder' | 'grns' | 'vendor' | 'department' | 'createdBy' | 'verifiedBy'> & {
  purchaseOrder: PopulatedRef;
  grns: PopulatedRef[];
  vendor: PopulatedRef;
  department: PopulatedRef;
  createdBy: PopulatedRef | null;
  verifiedBy: PopulatedRef | null;
};

const DETAIL_POPULATE = [
  { path: 'purchaseOrder', select: 'poNumber' },
  { path: 'grns', select: 'grnNumber' },
  { path: 'vendor', select: 'companyName' },
  { path: 'department', select: 'name' },
  { path: 'createdBy', select: 'firstName lastName' },
  { path: 'verifiedBy', select: 'firstName lastName' },
] as const;

function toDecimalNumber(value: Types.Decimal128 | null | undefined): number {
  return value ? Number(value.toString()) : 0;
}

function toItemDto(item: IInvoiceItem): InvoiceItemDto {
  return {
    purchaseOrderItem: item.purchaseOrderItem.toString(),
    itemName: item.itemName,
    quantity: item.quantity,
    unit: item.unit,
    unitPrice: toDecimalNumber(item.unitPrice),
    discountPercent: item.discountPercent,
    taxRate: item.taxRate,
    taxAmount: toDecimalNumber(item.taxAmount),
    totalPrice: toDecimalNumber(item.totalPrice),
  };
}

function toSummaryDto(doc: PopulatedInvoice): InvoiceSummaryDto {
  const grn = doc.grns[0];
  return {
    id: doc._id.toString(),
    invoiceNumber: doc.invoiceNumber,
    vendorInvoiceNumber: doc.vendorInvoiceNumber,
    purchaseOrder: { id: doc.purchaseOrder._id.toString(), poNumber: doc.purchaseOrder.poNumber ?? '' },
    grn: grn ? { id: grn._id.toString(), grnNumber: grn.grnNumber ?? '' } : null,
    vendor: { id: doc.vendor._id.toString(), companyName: doc.vendor.companyName ?? '' },
    department: { id: doc.department._id.toString(), name: doc.department.name ?? '' },
    invoiceDate: doc.invoiceDate,
    dueDate: doc.dueDate,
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
 * Invoices module — core business logic.
 *
 * An `Invoice` is only ever raised against a single VERIFIED `Grn` — never
 * a PENDING_VERIFICATION/REJECTED/DRAFT one — via `create()`'s own
 * `from-grn/:grnId` entry point, and only by that GRN's owning purchase
 * order's own creator (the same Department User who owns the rest of this
 * procurement chain so far: PO -> GRN -> Invoice). Every reference it
 * stores (purchaseOrder/grns/vendor) is permanent — nothing here ever
 * reassigns them, backed by `immutable: true` on the model itself.
 *
 * Creation goes to DRAFT, private to its creator (mirrors
 * `PurchaseOrdersService`'s own "DRAFT stays private" rule via
 * `draftVisibilityFilter`) — no notification fires and Accounts can't see
 * it until `submit()` moves it to SUBMITTED. From there only Accounts'
 * `verify()`/`reject()` can act; there is no `update()` at all, matching
 * `GrnService`'s own "no edit, only a terminal decision" philosophy once a
 * record reflects a real event.
 *
 * Partial invoicing: `computeInvoiceableQuantities()` derives, per GRN
 * item, `acceptedQuantity` minus whatever quantity every *other*
 * non-REJECTED invoice against the same GRN has already claimed — the
 * same "in-flight claim" pattern `GrnService.computeAvailableQuantities`
 * uses against a PO's own items. Nothing is ever written back to `Grn` or
 * `PurchaseOrderItem` — this module derives and tracks its own invoiced
 * quantity entirely on its own documents, the same "each module owns its
 * own progress" rule that kept `fulfillmentStatus` off `PurchaseOrder` and
 * `invoicedQuantity` off `GrnItem`.
 *
 * `Invoice.items` is an embedded subdocument array (unlike
 * `PurchaseOrderItem`/GRN's own items, which mirror a separate top-level
 * collection for PO/none respectively) — `create()` is therefore a single
 * atomic document insert with no separate collection to keep in sync, so
 * no transaction is needed for it.
 *
 * `markPaid()` is the one exception to "every action here has its own
 * route": it is called internally by the future `PaymentsService` once a
 * payment actually completes (the same cross-module call pattern
 * `PurchaseOrdersService.cancel` already uses to check `Invoice.exists`),
 * not exposed as its own HTTP endpoint — per the reviewed scope, Payment
 * Department's permission on *this* module is `invoices:read` only, and an
 * endpoint that could mark an invoice PAID with no real payment behind it
 * would be a hole. VERIFIED -> PAID only, via the same atomic
 * compare-and-swap `verify()`/`reject()` use, so it can never fire twice
 * for the same invoice and can never fire against a REJECTED one (REJECTED
 * is only reachable from SUBMITTED, never VERIFIED). There is no partial
 * variant — `Invoice` has no `amountPaid` field at all, so "one invoice,
 * one payment" is a structural property of the schema, not just a runtime
 * check.
 */
export class InvoicesService {
  private readonly notificationsService = new NotificationsService();

  // ---- Eligibility --------------------------------------------------------

  async checkEligibility(actorId: string, grnId: string): Promise<InvoiceEligibilityDto> {
    const grn = await Grn.findOne({ _id: grnId, isDeleted: false }).exec();
    if (!grn) {
      return { eligible: false, reason: 'GRN not found', items: [] };
    }
    if (grn.status !== GrnStatus.Verified) {
      return { eligible: false, reason: 'Only a verified GRN can be invoiced', items: [] };
    }

    const po = await PurchaseOrder.findOne({ _id: grn.purchaseOrder, isDeleted: false }).exec();
    if (!po) {
      return { eligible: false, reason: 'Purchase order not found', items: [] };
    }
    if (po.status === PurchaseOrderStatus.Cancelled) {
      return { eligible: false, reason: 'This purchase order has been cancelled', items: [] };
    }
    if (po.createdBy?.toString() !== actorId) {
      return { eligible: false, reason: "Only the purchase order's creator can raise an invoice against it", items: [] };
    }

    const items = await this.computeInvoiceableQuantities(grn);
    if (items.every((item) => item.invoiceableQuantity <= 0)) {
      return { eligible: false, reason: 'This GRN has already been fully invoiced', items: [] };
    }

    return { eligible: true, reason: null, items };
  }

  /**
   * "How much of this GRN's own accepted quantity is still invoiceable" per
   * item — `acceptedQuantity` minus whatever quantity every other
   * non-REJECTED invoice against this same GRN has already claimed, so two
   * invoices raised back-to-back against the same GRN can't double-claim
   * the same accepted quantity between them.
   */
  private async computeInvoiceableQuantities(grn: HydratedDocument<IGrn>): Promise<InvoiceEligibilityItemDto[]> {
    const poItems = await PurchaseOrderItem.find({ purchaseOrder: grn.purchaseOrder, isDeleted: false }).exec();
    const poItemsById = new Map(poItems.map((item) => [item._id.toString(), item]));

    const existingInvoices = await Invoice.find({
      grns: grn._id,
      isDeleted: false,
      status: { $ne: InvoiceStatus.Rejected },
    })
      .select('items')
      .exec();

    const invoiced = new Map<string, number>();
    for (const invoice of existingInvoices) {
      for (const item of invoice.items) {
        const key = item.purchaseOrderItem.toString();
        invoiced.set(key, (invoiced.get(key) ?? 0) + item.quantity);
      }
    }

    return grn.items.map((grnItem) => {
      const key = grnItem.purchaseOrderItem.toString();
      const poItem = poItemsById.get(key);
      const alreadyInvoiced = invoiced.get(key) ?? 0;
      const invoiceableQuantity = Math.max(0, grnItem.acceptedQuantity - alreadyInvoiced);
      return {
        purchaseOrderItemId: key,
        itemName: poItem?.itemName ?? '',
        unit: grnItem.unit,
        acceptedQuantity: grnItem.acceptedQuantity,
        invoiceableQuantity,
      };
    });
  }

  // ---- Create (DRAFT) ------------------------------------------------------

  async create(actorId: string, grnId: string, input: CreateInvoiceInput, meta: RequestMeta = {}): Promise<InvoiceDetailDto> {
    const grn = await Grn.findOne({ _id: grnId, isDeleted: false }).exec();
    if (!grn) {
      throw ApiError.notFound('GRN not found');
    }
    if (grn.status !== GrnStatus.Verified) {
      throw ApiError.badRequest('Only a verified GRN can be invoiced');
    }

    const po = await PurchaseOrder.findOne({ _id: grn.purchaseOrder, isDeleted: false }).exec();
    if (!po) {
      throw ApiError.notFound('Purchase order not found');
    }
    if (po.status === PurchaseOrderStatus.Cancelled) {
      throw ApiError.badRequest('This purchase order has been cancelled');
    }
    if (po.createdBy?.toString() !== actorId) {
      throw ApiError.forbidden("Only the purchase order's creator can raise an invoice against it");
    }

    const invoiceableByItem = new Map((await this.computeInvoiceableQuantities(grn)).map((i) => [i.purchaseOrderItemId, i]));
    const poItems = await PurchaseOrderItem.find({ purchaseOrder: grn.purchaseOrder, isDeleted: false }).exec();
    const poItemsById = new Map(poItems.map((item) => [item._id.toString(), item]));

    interface ComputedItem {
      purchaseOrderItem: Types.ObjectId;
      itemName: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      discountPercent: number;
      taxRate: number;
      taxAmount: number;
      totalPrice: number;
    }

    const computedItems: ComputedItem[] = [];
    for (const inputItem of input.items) {
      const poItem = poItemsById.get(inputItem.purchaseOrderItem);
      if (!poItem) {
        throw ApiError.badRequest(`Purchase order item ${inputItem.purchaseOrderItem} does not belong to this purchase order`);
      }
      const available = invoiceableByItem.get(inputItem.purchaseOrderItem);
      if (!available || inputItem.quantity > available.invoiceableQuantity) {
        throw ApiError.badRequest(
          `Cannot invoice more than the remaining verified quantity for ${poItem.itemName} (${available?.invoiceableQuantity ?? 0} remaining)`,
        );
      }

      const unitPrice = Number(poItem.unitPrice.toString());
      const lineSubtotal = unitPrice * inputItem.quantity;
      const discountAmount = lineSubtotal * (poItem.discountPercent / 100);
      const taxableAmount = lineSubtotal - discountAmount;
      const taxAmount = taxableAmount * (poItem.gstRate / 100);
      const totalPrice = taxableAmount + taxAmount;

      computedItems.push({
        purchaseOrderItem: poItem._id,
        itemName: poItem.itemName,
        quantity: inputItem.quantity,
        unit: poItem.unit,
        unitPrice,
        discountPercent: poItem.discountPercent,
        taxRate: poItem.gstRate,
        taxAmount,
        totalPrice,
      });
    }

    const subtotal = computedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity * (1 - item.discountPercent / 100), 0);
    const totalTax = computedItems.reduce((sum, item) => sum + item.taxAmount, 0);
    const totalAmount = computedItems.reduce((sum, item) => sum + item.totalPrice, 0);

    const year = new Date().getFullYear();
    const seq = await Counter.getNextSequence(CounterKey.Invoice, year);
    const invoiceNumber = formatInvoiceNumber(year, seq);

    const invoicePayload: Record<string, unknown> = {
      invoiceNumber,
      vendorInvoiceNumber: input.vendorInvoiceNumber,
      purchaseOrder: po._id,
      grns: [grn._id],
      vendor: po.vendor,
      company: po.company,
      branch: po.branch,
      department: po.department,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate,
      items: computedItems.map((item) => ({
        purchaseOrderItem: item.purchaseOrderItem,
        itemName: item.itemName,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: toDecimal128(item.unitPrice),
        discountPercent: item.discountPercent,
        taxRate: item.taxRate,
        taxAmount: toDecimal128(item.taxAmount),
        totalPrice: toDecimal128(item.totalPrice),
      })),
      subtotal: toDecimal128(subtotal),
      totalTax: toDecimal128(totalTax),
      totalAmount: toDecimal128(totalAmount),
      currency: po.currency,
      status: InvoiceStatus.Draft,
      remarks: input.remarks ?? undefined,
      createdBy: actorId,
    };

    let invoice: HydratedDocument<IInvoice>;
    try {
      const [doc] = await Invoice.create([invoicePayload]);
      if (!doc) {
        throw new Error('Failed to create invoice');
      }
      invoice = doc;
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && (error as { code: number }).code === 11000) {
        throw ApiError.conflict('An invoice with this vendor invoice number has already been recorded for this vendor');
      }
      throw error;
    }

    await this.audit(AuditAction.Create, invoice._id, actorId, [], meta);
    await this.recordActivity(invoice._id, actorId, `created ${invoice.invoiceNumber} against GRN ${grn.grnNumber}`);
    await this.recordPurchaseOrderActivity(po._id, actorId, `created invoice ${invoice.invoiceNumber} against this purchase order`);

    return this.getById(actorId, invoice._id.toString());
  }

  // ---- Submit ---------------------------------------------------------------

  /**
   * DRAFT -> SUBMITTED. Same atomic `findOneAndUpdate` compare-and-swap
   * `PurchaseOrdersService.submit`/`GrnService.verify` use, so a double-tap
   * on "Submit" (or two tabs) can only ever fire Accounts' notification
   * once — the loser gets a 409, not a silent no-op or a duplicate.
   */
  async submit(actorId: string, id: string, meta: RequestMeta = {}): Promise<InvoiceDetailDto> {
    const existing = await Invoice.findOne({ _id: id, isDeleted: false }).select('status createdBy').exec();
    if (!existing) {
      throw ApiError.notFound('Invoice not found');
    }
    if (existing.createdBy?.toString() !== actorId) {
      throw ApiError.forbidden('Only the creator can submit this invoice');
    }
    if (existing.status !== InvoiceStatus.Draft) {
      throw ApiError.badRequest('Only a draft invoice can be submitted');
    }

    const doc = await Invoice.findOneAndUpdate(
      { _id: id, isDeleted: false, status: InvoiceStatus.Draft },
      {
        $set: {
          status: InvoiceStatus.Submitted,
          submittedAt: new Date(),
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!doc) {
      throw ApiError.conflict('This invoice was already submitted');
    }

    const po = await PurchaseOrder.findById(doc.purchaseOrder).select('poNumber').exec();

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: InvoiceStatus.Draft, newValue: InvoiceStatus.Submitted },
    ], meta);
    await this.recordActivity(doc._id, actorId, `submitted ${doc.invoiceNumber}`);
    if (po) {
      await this.recordPurchaseOrderActivity(po._id, actorId, `submitted invoice ${doc.invoiceNumber} against this purchase order`);
    }

    await this.notifySubmitted(doc, po?.poNumber ?? '');

    return this.getById(actorId, id);
  }

  private async notifySubmitted(doc: HydratedDocument<IInvoice>, poNumber: string): Promise<void> {
    const roles = await RoleModel.find({ code: RoleConstant.AccountsDepartment }).exec();
    const accountsUsers = await User.find({ role: { $in: roles.map((r) => r._id) }, isDeleted: false, status: RecordStatus.Active })
      .select('_id')
      .exec();

    for (const user of accountsUsers) {
      try {
        await this.notificationsService.notifyInvoiceSubmitted(user._id.toString(), doc._id.toString(), doc.invoiceNumber, poNumber);
      } catch (error) {
        logger.error('Failed to notify Accounts of submitted invoice', { invoiceId: doc._id.toString(), userId: user._id.toString(), error });
      }
    }
  }

  // ---- Verify / reject --------------------------------------------------------

  async verify(actorId: string, id: string, input: VerifyInvoiceInput, meta: RequestMeta = {}): Promise<InvoiceDetailDto> {
    const existing = await Invoice.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('Invoice not found');
    }
    if (existing.status !== InvoiceStatus.Submitted) {
      throw ApiError.badRequest('Only a submitted invoice can be verified');
    }

    const claimed = await Invoice.findOneAndUpdate(
      { _id: id, isDeleted: false, status: InvoiceStatus.Submitted },
      {
        $set: {
          status: InvoiceStatus.Verified,
          verifiedBy: new Types.ObjectId(actorId),
          verifiedAt: new Date(),
          verificationRemarks: input.remarks ?? null,
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!claimed) {
      throw ApiError.conflict('This invoice has already been verified or rejected');
    }

    const po = await PurchaseOrder.findById(claimed.purchaseOrder).select('poNumber createdBy').exec();

    await this.audit(AuditAction.StatusChange, claimed._id, actorId, [
      { field: 'status', oldValue: InvoiceStatus.Submitted, newValue: InvoiceStatus.Verified },
    ], meta);
    await this.recordActivity(claimed._id, actorId, `verified ${claimed.invoiceNumber}`);
    if (po) {
      await this.recordPurchaseOrderActivity(po._id, actorId, `verified invoice ${claimed.invoiceNumber} against this purchase order`);
      if (po.createdBy) {
        try {
          await this.notificationsService.notifyInvoiceVerified(po.createdBy.toString(), claimed._id.toString(), claimed.invoiceNumber, po.poNumber);
        } catch (error) {
          logger.error('Failed to notify invoice creator of verification', { invoiceId: id, error });
        }
      }
    }

    return this.getById(actorId, id);
  }

  async reject(actorId: string, id: string, input: RejectInvoiceInput, meta: RequestMeta = {}): Promise<InvoiceDetailDto> {
    const existing = await Invoice.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('Invoice not found');
    }
    if (existing.status !== InvoiceStatus.Submitted) {
      throw ApiError.badRequest('Only a submitted invoice can be rejected');
    }

    const claimed = await Invoice.findOneAndUpdate(
      { _id: id, isDeleted: false, status: InvoiceStatus.Submitted },
      {
        $set: {
          status: InvoiceStatus.Rejected,
          verifiedBy: new Types.ObjectId(actorId),
          verifiedAt: new Date(),
          rejectionReason: input.reason,
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!claimed) {
      throw ApiError.conflict('This invoice has already been verified or rejected');
    }

    const po = await PurchaseOrder.findById(claimed.purchaseOrder).select('poNumber createdBy').exec();

    await this.audit(AuditAction.StatusChange, claimed._id, actorId, [
      { field: 'status', oldValue: InvoiceStatus.Submitted, newValue: InvoiceStatus.Rejected },
      { field: 'rejectionReason', oldValue: null, newValue: input.reason },
    ], meta);
    await this.recordActivity(claimed._id, actorId, `rejected ${claimed.invoiceNumber}: ${input.reason}`);
    if (po) {
      await this.recordPurchaseOrderActivity(po._id, actorId, `rejected invoice ${claimed.invoiceNumber} against this purchase order`);
      if (po.createdBy) {
        try {
          await this.notificationsService.notifyInvoiceRejected(po.createdBy.toString(), claimed._id.toString(), claimed.invoiceNumber, po.poNumber, input.reason);
        } catch (error) {
          logger.error('Failed to notify invoice creator of rejection', { invoiceId: id, error });
        }
      }
    }

    return this.getById(actorId, id);
  }

  // ---- Mark paid (internal — called by the future Payment module) ---------

  /**
   * VERIFIED -> PAID. Not routed through any controller — see class doc
   * comment. `actorId` is whichever Payment Department user completed the
   * payment, passed through by the caller for the audit/activity trail.
   */
  async markPaid(actorId: string, id: string, meta: RequestMeta = {}): Promise<InvoiceDetailDto> {
    const existing = await Invoice.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('Invoice not found');
    }
    if (existing.status !== InvoiceStatus.Verified) {
      throw ApiError.badRequest('Only a verified invoice can be marked as paid');
    }

    const claimed = await Invoice.findOneAndUpdate(
      { _id: id, isDeleted: false, status: InvoiceStatus.Verified },
      {
        $set: {
          status: InvoiceStatus.Paid,
          paidAt: new Date(),
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!claimed) {
      throw ApiError.conflict('This invoice has already been paid');
    }

    const po = await PurchaseOrder.findById(claimed.purchaseOrder).select('poNumber').exec();

    await this.audit(AuditAction.StatusChange, claimed._id, actorId, [
      { field: 'status', oldValue: InvoiceStatus.Verified, newValue: InvoiceStatus.Paid },
    ], meta);
    await this.recordActivity(claimed._id, actorId, `marked ${claimed.invoiceNumber} as paid`);
    if (po) {
      await this.recordPurchaseOrderActivity(po._id, actorId, `marked invoice ${claimed.invoiceNumber} as paid against this purchase order`);
    }

    return this.getById(actorId, id);
  }

  // ---- List / detail / activity -------------------------------------------

  /** "DRAFT should remain private to its creator" — same rule as `PurchaseOrdersService`/`GrnService`'s own `draftVisibilityFilter`. */
  private draftVisibilityFilter(actorId: string): QueryFilter<IInvoice> {
    return {
      $or: [{ status: { $ne: InvoiceStatus.Draft } }, { createdBy: new Types.ObjectId(actorId) }],
    };
  }

  async list(actorId: string, filters: InvoiceListFilters): Promise<InvoiceListResponseDto> {
    const filter: QueryFilter<IInvoice> = { isDeleted: false, ...this.draftVisibilityFilter(actorId) };
    if (filters.status) filter.status = filters.status;
    if (filters.purchaseOrder) filter.purchaseOrder = filters.purchaseOrder;
    if (filters.vendor) filter.vendor = filters.vendor;
    if (filters.department) filter.department = filters.department;

    const skip = getSkip(filters.page, filters.limit);
    const sortField = filters.sortBy ?? 'createdAt';
    const sortDirection = filters.sortOrder === 'asc' ? 1 : -1;

    const [docs, totalItems, counts] = await Promise.all([
      Invoice.find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .populate(DETAIL_POPULATE as never)
        .exec(),
      Invoice.countDocuments(filter).exec(),
      this.getStatusCounts(actorId),
    ]);

    return {
      items: (docs as unknown as PopulatedInvoice[]).map(toSummaryDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
      counts,
    };
  }

  private async getStatusCounts(actorId: string): Promise<InvoiceStatusCountsDto> {
    const grouped = await Invoice.aggregate<{ _id: InvoiceStatus; count: number }>([
      { $match: { isDeleted: false, ...this.draftVisibilityFilter(actorId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const byStatus = new Map(grouped.map((entry) => [entry._id, entry.count]));

    return {
      total: grouped.reduce((sum, entry) => sum + entry.count, 0),
      draft: byStatus.get(InvoiceStatus.Draft) ?? 0,
      submitted: byStatus.get(InvoiceStatus.Submitted) ?? 0,
      verified: byStatus.get(InvoiceStatus.Verified) ?? 0,
      rejected: byStatus.get(InvoiceStatus.Rejected) ?? 0,
      paid: byStatus.get(InvoiceStatus.Paid) ?? 0,
    };
  }

  async getById(actorId: string, id: string): Promise<InvoiceDetailDto> {
    const doc = await Invoice.findOne({ _id: id, isDeleted: false, ...this.draftVisibilityFilter(actorId) })
      .populate(DETAIL_POPULATE as never)
      .exec();
    if (!doc) {
      throw ApiError.notFound('Invoice not found');
    }
    const populated = doc as unknown as PopulatedInvoice;

    return {
      ...toSummaryDto(populated),
      items: doc.items.map(toItemDto),
      subtotal: toDecimalNumber(doc.subtotal),
      totalTax: toDecimalNumber(doc.totalTax),
      submittedAt: doc.submittedAt,
      verifiedBy: populated.verifiedBy
        ? { id: populated.verifiedBy._id.toString(), firstName: populated.verifiedBy.firstName ?? '', lastName: populated.verifiedBy.lastName ?? '' }
        : null,
      verifiedAt: doc.verifiedAt,
      verificationRemarks: doc.verificationRemarks,
      rejectionReason: doc.rejectionReason,
      paidAt: doc.paidAt,
      remarks: doc.remarks ?? null,
      updatedAt: doc.updatedAt,
    };
  }

  async getActivity(actorId: string, id: string): Promise<InvoiceActivityEntryDto[]> {
    const exists = await Invoice.exists({ _id: id, isDeleted: false, ...this.draftVisibilityFilter(actorId) });
    if (!exists) {
      throw ApiError.notFound('Invoice not found');
    }
    const entries = await ActivityLog.find({ entityType: EntityType.Invoice, entityId: id, isDeleted: false })
      .sort({ createdAt: -1 })
      .exec();
    return entries.map((entry) => ({ id: entry._id.toString(), description: entry.description, createdAt: entry.createdAt }));
  }

  // ---- Shared audit/activity helpers --------------------------------------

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
      entityType: EntityType.Invoice,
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

  private async recordActivity(invoiceId: Types.ObjectId, actorId: string, suffix: string): Promise<void> {
    try {
      const actor = await User.findById(actorId).select('firstName lastName').exec();
      const name = actor ? `${actor.firstName} ${actor.lastName}` : 'Someone';
      await ActivityLog.create({
        entityType: EntityType.Invoice,
        entityId: invoiceId,
        action: ActivityAction.StatusChanged,
        description: `${name} ${suffix}`,
        performedBy: actorId,
        status: LogStatus.Success,
      });
    } catch (error) {
      logger.error('Failed to record invoice activity', { invoiceId: invoiceId.toString(), error });
    }
  }

  /** Extends the *PO's own* unified lifecycle timeline — see `PurchaseOrdersService`'s/`GrnService`'s own doc comments on this exact contract. */
  private async recordPurchaseOrderActivity(purchaseOrderId: Types.ObjectId, actorId: string, suffix: string): Promise<void> {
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
      logger.error('Failed to record purchase order activity for invoice action', { purchaseOrderId: purchaseOrderId.toString(), error });
    }
  }
}
