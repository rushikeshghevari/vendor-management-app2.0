import type { HydratedDocument } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import { Invoice, InvoiceStatus, InvoicesService } from '@modules/invoices';
import { PurchaseOrder } from '@modules/purchase-orders';
import { User } from '@modules/users';
import { Role as RoleModel } from '@modules/auth';
import { Role as RoleConstant } from '@shared/constants';
import { NotificationsService } from '@modules/notifications';
import {
  ActivityAction,
  ActivityLog,
  AuditAction,
  AuditLog,
  EntityType,
  Counter,
  CounterKey,
  LogStatus,
  RecordStatus,
  withOptionalTransaction,
} from '@shared/database';
import { File, FileType, StorageProvider } from '@shared/upload';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { env } from '@config/env';
import { formatPaymentNumber } from './payments.constants';
import { Payment, PaymentStatus, type IPayment } from './payments.model';
import type {
  PaymentActivityEntryDto,
  PaymentAttachmentDto,
  PaymentDetailDto,
  PaymentEligibilityDto,
  PaymentListResponseDto,
  PaymentStatusCountsDto,
  PaymentSummaryDto,
} from './payments.dto';
import type { PaymentListFilters } from './payments.types';
import type { CreatePaymentInput } from './payments.validation';

/** IP/device captured for the audit trail — same local shape used by every other module's own service. */
export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

type PopulatedRef = { _id: Types.ObjectId; invoiceNumber?: string; poNumber?: string; companyName?: string; firstName?: string; lastName?: string };
type PopulatedPayment = Omit<IPayment, 'invoice' | 'purchaseOrder' | 'vendor' | 'processedBy' | 'releasedBy'> & {
  invoice: PopulatedRef;
  purchaseOrder: PopulatedRef | null;
  vendor: PopulatedRef;
  processedBy: PopulatedRef | null;
  releasedBy: PopulatedRef | null;
};

const DETAIL_POPULATE = [
  { path: 'invoice', select: 'invoiceNumber' },
  { path: 'purchaseOrder', select: 'poNumber' },
  { path: 'vendor', select: 'companyName' },
  { path: 'processedBy', select: 'firstName lastName' },
  { path: 'releasedBy', select: 'firstName lastName' },
] as const;

function toDecimalNumber(value: Types.Decimal128 | null | undefined): number {
  return value ? Number(value.toString()) : 0;
}

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code: number }).code === 11000);
}

function toSummaryDto(doc: PopulatedPayment): PaymentSummaryDto {
  return {
    id: doc._id.toString(),
    paymentNumber: doc.paymentNumber,
    invoice: { id: doc.invoice._id.toString(), invoiceNumber: doc.invoice.invoiceNumber ?? '' },
    purchaseOrder: doc.purchaseOrder ? { id: doc.purchaseOrder._id.toString(), poNumber: doc.purchaseOrder.poNumber ?? '' } : null,
    vendor: { id: doc.vendor._id.toString(), companyName: doc.vendor.companyName ?? '' },
    amount: toDecimalNumber(doc.amount),
    currency: doc.currency,
    paymentMethod: doc.paymentMethod,
    transactionReference: doc.transactionReference,
    paymentDate: doc.paymentDate,
    status: doc.status,
    processedBy: doc.processedBy
      ? { id: doc.processedBy._id.toString(), firstName: doc.processedBy.firstName ?? '', lastName: doc.processedBy.lastName ?? '' }
      : null,
    createdAt: doc.createdAt,
  };
}

/**
 * Payments module — core business logic.
 *
 * A `Payment` is only ever raised against a single VERIFIED `Invoice` —
 * never DRAFT/SUBMITTED/REJECTED, and never a second time against one
 * that's already PAID — via `create()`'s own `from-invoice/:invoiceId`
 * entry point. "One invoice, one payment" is structural, not just a
 * runtime check: `Payment.invoice` has a unique index, so a race between
 * two concurrent creation attempts against the same invoice can still only
 * ever let one through (the loser's insert throws E11000, caught and
 * surfaced as a 409).
 *
 * Two-step lifecycle, matching the reviewed business flow (Create Payment
 * -> Payment Processing -> Payment Successful): `create()` records the
 * payment as PENDING (Payment Department has recorded that money was
 * sent, same "record a real event" philosophy `GrnService`/`InvoicesService`
 * already use) and touches nothing else yet. `release()` is the actual
 * "Payment Successful" step — PENDING -> COMPLETED via the same atomic
 * `findOneAndUpdate` compare-and-swap every other module's own terminal
 * transition uses, then calls `InvoicesService.markPaid()` so Invoice's
 * own VERIFIED -> PAID transition happens right after. If `markPaid` fails
 * for any reason, the just-completed release is rolled back to PENDING
 * (a compensating update, not a real multi-document transaction spanning
 * `AuditLog`/`ActivityLog` too — those helpers don't thread a session
 * through, the same limitation `PurchaseOrdersService`'s own creation path
 * already documents) so a `Payment` can never be left COMPLETED while its
 * `Invoice` never actually reached PAID.
 *
 * References `Invoice`/`PurchaseOrder`/`Vendor` by id only
 * (`immutable: true` on the model) — `amount`/`currency` are the one
 * exception, snapshotted from `Invoice.totalAmount`/`currency` at creation
 * time, never client-supplied: not duplicated *display* data, but the
 * payment record's own required fact of how much was actually paid.
 */
export class PaymentsService {
  private readonly notificationsService = new NotificationsService();
  private readonly invoicesService = new InvoicesService();

  // ---- Eligibility --------------------------------------------------------

  async checkEligibility(_actorId: string, invoiceId: string): Promise<PaymentEligibilityDto> {
    const invoice = await Invoice.findOne({ _id: invoiceId, isDeleted: false }).exec();
    if (!invoice) {
      return { eligible: false, reason: 'Invoice not found' };
    }
    if (invoice.status !== InvoiceStatus.Verified) {
      return { eligible: false, reason: 'Only a verified invoice can be paid' };
    }
    const existing = await Payment.exists({ invoice: invoice._id, isDeleted: false });
    if (existing) {
      return { eligible: false, reason: 'A payment has already been recorded against this invoice' };
    }
    return { eligible: true, reason: null };
  }

  // ---- Create (PENDING) -----------------------------------------------------

  async create(
    actorId: string,
    invoiceId: string,
    input: CreatePaymentInput,
    files: Express.Multer.File[],
    meta: RequestMeta = {},
  ): Promise<PaymentDetailDto> {
    const invoice = await Invoice.findOne({ _id: invoiceId, isDeleted: false }).exec();
    if (!invoice) {
      throw ApiError.notFound('Invoice not found');
    }
    if (invoice.status !== InvoiceStatus.Verified) {
      throw ApiError.badRequest('Only a verified invoice can be paid');
    }

    const existing = await Payment.exists({ invoice: invoice._id, isDeleted: false });
    if (existing) {
      throw ApiError.conflict('A payment has already been recorded against this invoice');
    }

    const year = new Date().getFullYear();
    const seq = await Counter.getNextSequence(CounterKey.Payment, year);
    const paymentNumber = formatPaymentNumber(year, seq);
    const paymentId = new Types.ObjectId();

    const paymentPayload: Record<string, unknown> & { _id: Types.ObjectId } = {
      _id: paymentId,
      paymentNumber,
      invoice: invoice._id,
      vendor: invoice.vendor,
      purchaseOrder: invoice.purchaseOrder,
      company: invoice.company,
      branch: invoice.branch,
      amount: invoice.totalAmount,
      currency: invoice.currency,
      paymentMethod: input.paymentMethod,
      transactionReference: input.transactionReference,
      paymentDate: input.paymentDate,
      status: PaymentStatus.Pending,
      processedBy: actorId,
      remarks: input.remarks ?? undefined,
      createdBy: actorId,
    };

    let payment: HydratedDocument<IPayment>;
    try {
      payment = await this.createPaymentRecord(paymentPayload);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw ApiError.conflict('A payment has already been recorded against this invoice');
      }
      throw error;
    }

    if (files.length > 0) {
      const fileDocs = await File.insertMany(
        files.map((file) => ({
          entityType: EntityType.Payment,
          entityId: payment._id,
          fileType: FileType.Attachment,
          originalName: file.originalname,
          storedName: file.filename,
          mimeType: file.mimetype,
          fileSize: file.size,
          storageProvider: StorageProvider.Local,
          storageUrl: file.filename,
          uploadedBy: actorId,
        })),
      );
      payment.attachments = fileDocs.map((doc) => doc._id);
      await payment.save();
    }

    await this.audit(AuditAction.Create, payment._id, actorId, [], meta);
    await this.recordActivity(payment._id, actorId, `recorded ${payment.paymentNumber} against invoice ${invoice.invoiceNumber}`);
    if (invoice.purchaseOrder) {
      await this.recordPurchaseOrderActivity(invoice.purchaseOrder, actorId, `recorded payment ${payment.paymentNumber} against this purchase order`);
    }

    return this.getById(actorId, payment._id.toString());
  }

  /** `Payment.create()` alone is a single-document write, already atomic — the transaction helper here exists purely for the compensating-cleanup convention every other module's own create path uses, not because this call itself spans collections. */
  private async createPaymentRecord(payload: Record<string, unknown> & { _id: Types.ObjectId }): Promise<HydratedDocument<IPayment>> {
    return withOptionalTransaction(async (session) => {
      const options = session ? { session } : {};
      const [doc] = await Payment.create([payload], options);
      if (!doc) {
        throw new Error('Failed to create payment');
      }
      return doc;
    });
  }

  // ---- Release (PENDING -> COMPLETED, marks the Invoice PAID) -------------

  async release(actorId: string, id: string, meta: RequestMeta = {}): Promise<PaymentDetailDto> {
    const existing = await Payment.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('Payment not found');
    }
    if (existing.status !== PaymentStatus.Pending) {
      throw ApiError.badRequest('Only a pending payment can be released');
    }

    const claimed = await Payment.findOneAndUpdate(
      { _id: id, isDeleted: false, status: PaymentStatus.Pending },
      {
        $set: {
          status: PaymentStatus.Completed,
          releasedBy: new Types.ObjectId(actorId),
          releasedAt: new Date(),
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!claimed) {
      throw ApiError.conflict('This payment has already been released');
    }

    try {
      await this.invoicesService.markPaid(actorId, claimed.invoice.toString(), meta);
    } catch (error) {
      await Payment.updateOne(
        { _id: id },
        { $set: { status: PaymentStatus.Pending, releasedBy: null, releasedAt: null } },
      ).catch((rollbackError: unknown) => {
        logger.error('Failed to roll back payment release after markPaid failure', { paymentId: id, rollbackError });
      });
      throw error;
    }

    const invoice = await Invoice.findById(claimed.invoice).select('invoiceNumber purchaseOrder').exec();
    const po = invoice?.purchaseOrder
      ? await PurchaseOrder.findById(invoice.purchaseOrder).select('poNumber createdBy').exec()
      : null;

    await this.audit(AuditAction.StatusChange, claimed._id, actorId, [
      { field: 'status', oldValue: PaymentStatus.Pending, newValue: PaymentStatus.Completed },
    ], meta);
    await this.recordActivity(claimed._id, actorId, `released ${claimed.paymentNumber} — payment successful`);
    if (po) {
      await this.recordPurchaseOrderActivity(po._id, actorId, `completed payment ${claimed.paymentNumber} against this purchase order`);
    }

    await this.notifyCompleted(claimed, po?.poNumber ?? '', po?.createdBy?.toString() ?? null);

    return this.getById(actorId, id);
  }

  /** "Notify Department User after successful payment" + "Notify Accounts after payment completion." */
  private async notifyCompleted(payment: HydratedDocument<IPayment>, poNumber: string, departmentUserId: string | null): Promise<void> {
    const amountLabel = `${payment.currency} ${toDecimalNumber(payment.amount).toFixed(2)}`;

    if (departmentUserId) {
      try {
        await this.notificationsService.notifyPaymentCompleted(departmentUserId, payment._id.toString(), poNumber, amountLabel);
      } catch (error) {
        logger.error('Failed to notify department user of completed payment', { paymentId: payment._id.toString(), error });
      }
    }

    const roles = await RoleModel.find({ code: RoleConstant.AccountsDepartment }).exec();
    const accountsUsers = await User.find({ role: { $in: roles.map((r) => r._id) }, isDeleted: false, status: RecordStatus.Active })
      .select('_id')
      .exec();
    for (const user of accountsUsers) {
      try {
        await this.notificationsService.notifyPaymentCompleted(user._id.toString(), payment._id.toString(), poNumber, amountLabel);
      } catch (error) {
        logger.error('Failed to notify Accounts of completed payment', { paymentId: payment._id.toString(), userId: user._id.toString(), error });
      }
    }
  }

  // ---- List / detail / activity -------------------------------------------

  async list(filters: PaymentListFilters): Promise<PaymentListResponseDto> {
    const filter: QueryFilter<IPayment> = { isDeleted: false };
    if (filters.status) filter.status = filters.status;
    if (filters.purchaseOrder) filter.purchaseOrder = filters.purchaseOrder;
    if (filters.vendor) filter.vendor = filters.vendor;
    if (filters.invoice) filter.invoice = filters.invoice;

    const skip = getSkip(filters.page, filters.limit);
    const sortField = filters.sortBy ?? 'createdAt';
    const sortDirection = filters.sortOrder === 'asc' ? 1 : -1;

    const [docs, totalItems, counts] = await Promise.all([
      Payment.find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .populate(DETAIL_POPULATE as never)
        .exec(),
      Payment.countDocuments(filter).exec(),
      this.getStatusCounts(),
    ]);

    return {
      items: (docs as unknown as PopulatedPayment[]).map(toSummaryDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
      counts,
    };
  }

  private async getStatusCounts(): Promise<PaymentStatusCountsDto> {
    const grouped = await Payment.aggregate<{ _id: PaymentStatus; count: number }>([
      { $match: { isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const byStatus = new Map(grouped.map((entry) => [entry._id, entry.count]));

    return {
      total: grouped.reduce((sum, entry) => sum + entry.count, 0),
      pending: byStatus.get(PaymentStatus.Pending) ?? 0,
      completed: byStatus.get(PaymentStatus.Completed) ?? 0,
      failed: byStatus.get(PaymentStatus.Failed) ?? 0,
      cancelled: byStatus.get(PaymentStatus.Cancelled) ?? 0,
      reversed: byStatus.get(PaymentStatus.Reversed) ?? 0,
    };
  }

  async getById(_actorId: string, id: string): Promise<PaymentDetailDto> {
    const doc = await Payment.findOne({ _id: id, isDeleted: false })
      .populate(DETAIL_POPULATE as never)
      .exec();
    if (!doc) {
      throw ApiError.notFound('Payment not found');
    }
    const populated = doc as unknown as PopulatedPayment;

    const attachmentFiles = doc.attachments.length > 0 ? await File.find({ _id: { $in: doc.attachments }, isDeleted: false }).exec() : [];
    const attachments: PaymentAttachmentDto[] = attachmentFiles.map((file) => ({
      id: file._id.toString(),
      originalName: file.originalName,
      url: `${env.APP_URL}/uploads/${file.storageUrl}`,
    }));

    return {
      ...toSummaryDto(populated),
      releasedBy: populated.releasedBy
        ? { id: populated.releasedBy._id.toString(), firstName: populated.releasedBy.firstName ?? '', lastName: populated.releasedBy.lastName ?? '' }
        : null,
      releasedAt: doc.releasedAt,
      attachments,
      remarks: doc.remarks ?? null,
      updatedAt: doc.updatedAt,
    };
  }

  async getActivity(id: string): Promise<PaymentActivityEntryDto[]> {
    const exists = await Payment.exists({ _id: id, isDeleted: false });
    if (!exists) {
      throw ApiError.notFound('Payment not found');
    }
    const entries = await ActivityLog.find({ entityType: EntityType.Payment, entityId: id, isDeleted: false })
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
      entityType: EntityType.Payment,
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

  private async recordActivity(paymentId: Types.ObjectId, actorId: string, suffix: string): Promise<void> {
    try {
      const actor = await User.findById(actorId).select('firstName lastName').exec();
      const name = actor ? `${actor.firstName} ${actor.lastName}` : 'Someone';
      await ActivityLog.create({
        entityType: EntityType.Payment,
        entityId: paymentId,
        action: ActivityAction.StatusChanged,
        description: `${name} ${suffix}`,
        performedBy: actorId,
        status: LogStatus.Success,
      });
    } catch (error) {
      logger.error('Failed to record payment activity', { paymentId: paymentId.toString(), error });
    }
  }

  /** Extends the *PO's own* unified lifecycle timeline — see `PurchaseOrdersService`'s/`GrnService`'s/`InvoicesService`'s own doc comments on this exact contract. */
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
      logger.error('Failed to record purchase order activity for payment action', { purchaseOrderId: purchaseOrderId.toString(), error });
    }
  }
}
