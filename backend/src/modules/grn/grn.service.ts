import type { HydratedDocument } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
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
  withOptionalTransaction,
} from '@shared/database';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { formatGrnNumber } from './grn.constants';
import { Grn, GrnStatus, type IGrn, type IGrnItem } from './grn.model';
import type {
  GrnActivityEntryDto,
  GrnDetailDto,
  GrnEligibilityDto,
  GrnItemDto,
  GrnListResponseDto,
  GrnStatusCountsDto,
  GrnSummaryDto,
} from './grn.dto';
import type { GrnListFilters } from './grn.types';
import type { CreateGrnInput, RejectGrnInput, VerifyGrnInput } from './grn.validation';

/** IP/device captured for the audit trail — same local shape used by every other module's own service (`requirements.service.ts`, `purchase-orders.service.ts`). */
export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

type PopulatedRef = { _id: Types.ObjectId; poNumber?: string; companyName?: string; name?: string; firstName?: string; lastName?: string; itemName?: string };
type PopulatedGrn = Omit<IGrn, 'purchaseOrder' | 'vendor' | 'department' | 'receivedBy' | 'verifiedBy' | 'items'> & {
  purchaseOrder: PopulatedRef;
  vendor: PopulatedRef;
  department: PopulatedRef;
  receivedBy: PopulatedRef | null;
  verifiedBy: PopulatedRef | null;
  items: (Omit<IGrnItem, 'purchaseOrderItem'> & { purchaseOrderItem: PopulatedRef })[];
};

const DETAIL_POPULATE = [
  { path: 'purchaseOrder', select: 'poNumber' },
  { path: 'vendor', select: 'companyName' },
  { path: 'department', select: 'name' },
  { path: 'receivedBy', select: 'firstName lastName' },
  { path: 'verifiedBy', select: 'firstName lastName' },
  { path: 'items.purchaseOrderItem', select: 'itemName' },
] as const;

function toItemDto(item: PopulatedGrn['items'][number]): GrnItemDto {
  return {
    purchaseOrderItem: item.purchaseOrderItem._id.toString(),
    itemName: item.purchaseOrderItem.itemName ?? '',
    orderedQuantity: item.orderedQuantity,
    receivedQuantity: item.receivedQuantity,
    acceptedQuantity: item.acceptedQuantity,
    rejectedQuantity: item.rejectedQuantity,
    rejectionReason: item.rejectionReason,
    unit: item.unit,
    condition: item.condition,
    remarks: item.remarks,
  };
}

function toSummaryDto(doc: PopulatedGrn): GrnSummaryDto {
  return {
    id: doc._id.toString(),
    grnNumber: doc.grnNumber,
    purchaseOrder: { id: doc.purchaseOrder._id.toString(), poNumber: doc.purchaseOrder.poNumber ?? '' },
    vendor: { id: doc.vendor._id.toString(), companyName: doc.vendor.companyName ?? '' },
    department: { id: doc.department._id.toString(), name: doc.department.name ?? '' },
    receivedBy: doc.receivedBy
      ? { id: doc.receivedBy._id.toString(), firstName: doc.receivedBy.firstName ?? '', lastName: doc.receivedBy.lastName ?? '' }
      : null,
    receivedDate: doc.receivedDate,
    status: doc.status,
    isFullyReceived: doc.isFullyReceived,
    createdAt: doc.createdAt,
  };
}

/**
 * GRN module — core business logic.
 *
 * A GRN is only ever raised against a PO that has actually gone to the
 * vendor (SENT_TO_VENDOR/VENDOR_ACCEPTED, never DRAFT/SUBMITTED/CANCELLED),
 * and only by that PO's own creator — the same Department User who owns
 * the rest of its lifecycle so far. Recording one goes straight to
 * PENDING_VERIFICATION (no separate draft/submit split — a GRN is a record
 * of a physical event that already happened, not a form filled in over
 * time) and is immutable from then on: there is no `update()` here at
 * all, only `verify`/`reject`, mirroring `PurchaseOrdersService`'s own
 * "no edit, only a terminal decision" philosophy.
 *
 * `PurchaseOrderItem.receivedQuantity`/`pendingQuantity` — the PO module's
 * own running-total fields, present since before this module existed —
 * are only updated at `verify()`, never at creation: an unverified GRN's
 * claimed quantities are provisional, and applying them early would need
 * a compensating rollback on `reject()` this way avoids entirely. Per
 * `PurchaseOrdersService`'s own class doc comment, every create/verify/
 * reject here also appends to the *PO's own* `ActivityLog` timeline
 * (`entityType: PurchaseOrder`), not just this GRN's — so "GRN Created" /
 * "GRN Verified" / "GRN Rejected" show up in the PO's unified lifecycle
 * view for free.
 *
 * Downstream contract for the Invoice module (mirrors
 * `PurchaseOrdersService`'s own note on GRN/Invoice/Payment): Invoice must
 * only be raised against a GRN whose `status` is `VERIFIED` at the moment
 * of invoicing (never `PENDING_VERIFICATION`/`REJECTED`/`DRAFT`) — checked
 * by importing `Grn`/`GrnStatus` directly, the same cross-module pattern
 * this service already uses for `PurchaseOrder`. For partial invoicing,
 * Invoice tracks its own "how much of this GRN item have I already
 * invoiced" on its own side (its `InvoiceItem`s already reference
 * `purchaseOrderItem`) rather than this module exposing an
 * `invoicedQuantity` on `GrnItem` — same reasoning as not storing a
 * `fulfillmentStatus` on `PurchaseOrder`: each module owns and derives its
 * own progress instead of another module writing into this one's schema.
 */
export class GrnService {
  private readonly notificationsService = new NotificationsService();

  // ---- Eligibility --------------------------------------------------------

  async checkEligibility(actorId: string, purchaseOrderId: string): Promise<GrnEligibilityDto> {
    const po = await PurchaseOrder.findOne({ _id: purchaseOrderId, isDeleted: false }).exec();
    if (!po) {
      return { eligible: false, reason: 'Purchase order not found', pendingItems: [] };
    }
    if (po.createdBy?.toString() !== actorId) {
      return { eligible: false, reason: "Only the purchase order's creator can record a GRN against it", pendingItems: [] };
    }
    if (po.status !== PurchaseOrderStatus.SentToVendor && po.status !== PurchaseOrderStatus.VendorAccepted) {
      return { eligible: false, reason: 'The purchase order must have been sent to the vendor first', pendingItems: [] };
    }

    const pendingItems = await this.computeAvailableQuantities(po._id.toString());
    if (pendingItems.every((item) => item.pendingQuantity <= 0)) {
      return { eligible: false, reason: 'This purchase order has already been fully received', pendingItems: [] };
    }

    return { eligible: true, reason: null, pendingItems };
  }

  /**
   * "How much is actually still available to claim right now" per PO
   * item — `PurchaseOrderItem.pendingQuantity` alone isn't enough, since
   * it only reflects *verified* GRNs; this also subtracts whatever any
   * still-unverified GRN against the same PO has already claimed, so two
   * GRNs recorded back-to-back (before either is verified) can't
   * over-claim the same stock between them.
   */
  private async computeAvailableQuantities(purchaseOrderId: string): Promise<
    { purchaseOrderItemId: string; itemName: string; unit: string; orderedQuantity: number; pendingQuantity: number }[]
  > {
    const [poItems, inFlightGrns] = await Promise.all([
      PurchaseOrderItem.find({ purchaseOrder: purchaseOrderId, isDeleted: false }).exec(),
      Grn.find({
        purchaseOrder: purchaseOrderId,
        isDeleted: false,
        status: { $in: [GrnStatus.Draft, GrnStatus.PendingVerification] },
      })
        .select('items')
        .exec(),
    ]);

    const claimed = new Map<string, number>();
    for (const grn of inFlightGrns) {
      for (const item of grn.items) {
        const key = item.purchaseOrderItem.toString();
        claimed.set(key, (claimed.get(key) ?? 0) + item.receivedQuantity);
      }
    }

    return poItems.map((item) => {
      const alreadyClaimed = claimed.get(item._id.toString()) ?? 0;
      const available = Math.max(0, item.quantity - item.receivedQuantity - alreadyClaimed);
      return {
        purchaseOrderItemId: item._id.toString(),
        itemName: item.itemName,
        unit: item.unit,
        orderedQuantity: item.quantity,
        pendingQuantity: available,
      };
    });
  }

  // ---- Create from purchase order -----------------------------------------

  async create(actorId: string, purchaseOrderId: string, input: CreateGrnInput, meta: RequestMeta = {}): Promise<GrnDetailDto> {
    const po = await PurchaseOrder.findOne({ _id: purchaseOrderId, isDeleted: false }).exec();
    if (!po) {
      throw ApiError.notFound('Purchase order not found');
    }
    if (po.createdBy?.toString() !== actorId) {
      throw ApiError.forbidden("Only the purchase order's creator can record a GRN against it");
    }
    if (po.status !== PurchaseOrderStatus.SentToVendor && po.status !== PurchaseOrderStatus.VendorAccepted) {
      throw ApiError.badRequest('The purchase order must have been sent to the vendor first');
    }

    const availableByItem = new Map((await this.computeAvailableQuantities(purchaseOrderId)).map((i) => [i.purchaseOrderItemId, i]));
    const poItems = await PurchaseOrderItem.find({ purchaseOrder: purchaseOrderId, isDeleted: false }).exec();
    const poItemsById = new Map(poItems.map((item) => [item._id.toString(), item]));

    const grnItems: (Pick<IGrnItem, 'orderedQuantity' | 'receivedQuantity' | 'acceptedQuantity' | 'rejectedQuantity' | 'rejectionReason' | 'unit' | 'condition' | 'remarks'> & { purchaseOrderItem: Types.ObjectId })[] = [];
    for (const inputItem of input.items) {
      const poItem = poItemsById.get(inputItem.purchaseOrderItem);
      if (!poItem) {
        throw ApiError.badRequest(`Purchase order item ${inputItem.purchaseOrderItem} does not belong to this purchase order`);
      }
      const available = availableByItem.get(inputItem.purchaseOrderItem);
      if (!available || inputItem.receivedQuantity > available.pendingQuantity) {
        throw ApiError.badRequest(
          `Cannot receive more than the pending quantity for ${poItem.itemName} (${available?.pendingQuantity ?? 0} remaining)`,
        );
      }
      grnItems.push({
        purchaseOrderItem: poItem._id,
        orderedQuantity: poItem.quantity,
        receivedQuantity: inputItem.receivedQuantity,
        acceptedQuantity: inputItem.acceptedQuantity,
        rejectedQuantity: inputItem.rejectedQuantity,
        rejectionReason: inputItem.rejectionReason ?? null,
        unit: poItem.unit,
        condition: inputItem.condition,
        remarks: inputItem.remarks ?? null,
      });
    }

    const year = new Date().getFullYear();
    const seq = await Counter.getNextSequence(CounterKey.Grn, year);
    const grnNumber = formatGrnNumber(year, seq);

    const grnPayload: Record<string, unknown> = {
      grnNumber,
      purchaseOrder: po._id,
      vendor: po.vendor,
      company: po.company,
      branch: po.branch,
      department: po.department,
      receivedBy: actorId,
      receivedDate: input.receivedDate,
      items: grnItems,
      status: GrnStatus.PendingVerification,
      remarks: input.remarks ?? undefined,
      createdBy: actorId,
    };
    const [grn] = await Grn.create([grnPayload]);
    if (!grn) {
      throw new Error('Failed to create GRN');
    }

    await this.audit(AuditAction.Create, grn._id, actorId, [], meta);
    await this.recordActivity(grn._id, actorId, `recorded ${grn.grnNumber} against purchase order ${po.poNumber}`);
    await this.recordPurchaseOrderActivity(po._id, actorId, `recorded goods receipt ${grn.grnNumber} against this purchase order`);

    await this.notifyRecorded(grn, po.poNumber, actorId);

    return this.getById(actorId, grn._id.toString());
  }

  private async notifyRecorded(grn: HydratedDocument<IGrn>, poNumber: string, actorId: string): Promise<void> {
    const [roles, actor] = await Promise.all([
      RoleModel.find({ code: RoleConstant.AccountsDepartment }).exec(),
      User.findById(actorId).select('firstName lastName').exec(),
    ]);
    const accountsUsers = await User.find({ role: { $in: roles.map((r) => r._id) }, isDeleted: false, status: RecordStatus.Active })
      .select('_id')
      .exec();
    const receivedByName = actor ? `${actor.firstName} ${actor.lastName}`.trim() : 'Someone';

    for (const user of accountsUsers) {
      try {
        await this.notificationsService.notifyGrnRecorded(user._id.toString(), grn._id.toString(), grn.grnNumber, poNumber, receivedByName);
      } catch (error) {
        logger.error('Failed to notify Accounts of recorded GRN', { grnId: grn._id.toString(), userId: user._id.toString(), error });
      }
    }
  }

  // ---- Verify / reject ------------------------------------------------------

  /**
   * PENDING_VERIFICATION -> VERIFIED. Only now does this GRN's accepted
   * quantities apply to `PurchaseOrderItem.receivedQuantity`/
   * `pendingQuantity` — see class doc comment for why verification, not
   * creation, is when that happens. The status flip itself is the same
   * atomic `findOneAndUpdate` compare-and-swap `PurchaseOrdersService`
   * uses, so a double-tap on "Verify" can't apply the same GRN's
   * quantities to the PO twice.
   */
  async verify(actorId: string, id: string, input: VerifyGrnInput, meta: RequestMeta = {}): Promise<GrnDetailDto> {
    const existing = await Grn.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('GRN not found');
    }
    if (existing.status !== GrnStatus.PendingVerification) {
      throw ApiError.badRequest('Only a GRN pending verification can be verified');
    }

    const claimed = await Grn.findOneAndUpdate(
      { _id: id, isDeleted: false, status: GrnStatus.PendingVerification },
      {
        $set: {
          status: GrnStatus.Verified,
          verifiedBy: new Types.ObjectId(actorId),
          verifiedAt: new Date(),
          verificationRemarks: input.remarks ?? null,
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!claimed) {
      throw ApiError.conflict('This GRN has already been verified or rejected');
    }

    await withOptionalTransaction(async (session) => {
      const options = session ? { session } : {};
      for (const item of claimed.items) {
        const poItem = await PurchaseOrderItem.findById(item.purchaseOrderItem).session(session).exec();
        if (!poItem) continue;
        const receivedQuantity = poItem.receivedQuantity + item.acceptedQuantity;
        await PurchaseOrderItem.updateOne(
          { _id: poItem._id },
          { $set: { receivedQuantity, pendingQuantity: Math.max(0, poItem.quantity - receivedQuantity) } },
          options,
        ).exec();
      }
    });

    const remainingItems = await PurchaseOrderItem.find({ purchaseOrder: claimed.purchaseOrder, isDeleted: false }).exec();
    const isFullyReceived = remainingItems.every((item) => item.pendingQuantity <= 0);
    if (isFullyReceived !== claimed.isFullyReceived) {
      claimed.isFullyReceived = isFullyReceived;
      await claimed.save();
    }

    const po = await PurchaseOrder.findById(claimed.purchaseOrder).select('poNumber createdBy').exec();

    await this.audit(AuditAction.StatusChange, claimed._id, actorId, [
      { field: 'status', oldValue: GrnStatus.PendingVerification, newValue: GrnStatus.Verified },
    ], meta);
    await this.recordActivity(claimed._id, actorId, `verified ${claimed.grnNumber}`);
    if (po) {
      await this.recordPurchaseOrderActivity(po._id, actorId, `verified goods receipt ${claimed.grnNumber} against this purchase order`);
      if (po.createdBy) {
        try {
          await this.notificationsService.notifyGrnVerified(po.createdBy.toString(), claimed._id.toString(), claimed.grnNumber, po.poNumber);
        } catch (error) {
          logger.error('Failed to notify GRN creator of verification', { grnId: id, error });
        }
      }
    }

    return this.getById(actorId, id);
  }

  /**
   * PENDING_VERIFICATION -> REJECTED. No `PurchaseOrderItem` changes at
   * all — nothing was ever applied to the PO's running totals for an
   * unverified GRN, so there is nothing to roll back.
   */
  async reject(actorId: string, id: string, input: RejectGrnInput, meta: RequestMeta = {}): Promise<GrnDetailDto> {
    const existing = await Grn.findOne({ _id: id, isDeleted: false }).exec();
    if (!existing) {
      throw ApiError.notFound('GRN not found');
    }
    if (existing.status !== GrnStatus.PendingVerification) {
      throw ApiError.badRequest('Only a GRN pending verification can be rejected');
    }

    const claimed = await Grn.findOneAndUpdate(
      { _id: id, isDeleted: false, status: GrnStatus.PendingVerification },
      {
        $set: {
          status: GrnStatus.Rejected,
          verifiedBy: new Types.ObjectId(actorId),
          verifiedAt: new Date(),
          verificationRemarks: input.reason,
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { new: true },
    ).exec();
    if (!claimed) {
      throw ApiError.conflict('This GRN has already been verified or rejected');
    }

    const po = await PurchaseOrder.findById(claimed.purchaseOrder).select('poNumber createdBy').exec();

    await this.audit(AuditAction.StatusChange, claimed._id, actorId, [
      { field: 'status', oldValue: GrnStatus.PendingVerification, newValue: GrnStatus.Rejected },
      { field: 'verificationRemarks', oldValue: null, newValue: input.reason },
    ], meta);
    await this.recordActivity(claimed._id, actorId, `rejected ${claimed.grnNumber}: ${input.reason}`);
    if (po) {
      await this.recordPurchaseOrderActivity(po._id, actorId, `rejected goods receipt ${claimed.grnNumber} against this purchase order`);
      if (po.createdBy) {
        try {
          await this.notificationsService.notifyGrnRejected(po.createdBy.toString(), claimed._id.toString(), claimed.grnNumber, po.poNumber, input.reason);
        } catch (error) {
          logger.error('Failed to notify GRN creator of rejection', { grnId: id, error });
        }
      }
    }

    return this.getById(actorId, id);
  }

  // ---- List / detail / activity -------------------------------------------

  async list(filters: GrnListFilters): Promise<GrnListResponseDto> {
    const filter: QueryFilter<IGrn> = { isDeleted: false };
    if (filters.status) filter.status = filters.status;
    if (filters.purchaseOrder) filter.purchaseOrder = filters.purchaseOrder;
    if (filters.vendor) filter.vendor = filters.vendor;
    if (filters.department) filter.department = filters.department;

    const skip = getSkip(filters.page, filters.limit);
    const sortField = filters.sortBy ?? 'createdAt';
    const sortDirection = filters.sortOrder === 'asc' ? 1 : -1;

    const [docs, totalItems, counts] = await Promise.all([
      Grn.find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .populate(DETAIL_POPULATE as never)
        .exec(),
      Grn.countDocuments(filter).exec(),
      this.getStatusCounts(),
    ]);

    return {
      items: (docs as unknown as PopulatedGrn[]).map(toSummaryDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
      counts,
    };
  }

  private async getStatusCounts(): Promise<GrnStatusCountsDto> {
    const grouped = await Grn.aggregate<{ _id: GrnStatus; count: number }>([
      { $match: { isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const byStatus = new Map(grouped.map((entry) => [entry._id, entry.count]));

    return {
      total: grouped.reduce((sum, entry) => sum + entry.count, 0),
      draft: byStatus.get(GrnStatus.Draft) ?? 0,
      pendingVerification: byStatus.get(GrnStatus.PendingVerification) ?? 0,
      verified: byStatus.get(GrnStatus.Verified) ?? 0,
      rejected: byStatus.get(GrnStatus.Rejected) ?? 0,
      closed: byStatus.get(GrnStatus.Closed) ?? 0,
    };
  }

  async getById(_actorId: string, id: string): Promise<GrnDetailDto> {
    const doc = await Grn.findOne({ _id: id, isDeleted: false })
      .populate(DETAIL_POPULATE as never)
      .exec();
    if (!doc) {
      throw ApiError.notFound('GRN not found');
    }
    const populated = doc as unknown as PopulatedGrn;

    return {
      ...toSummaryDto(populated),
      items: populated.items.map(toItemDto),
      verifiedBy: populated.verifiedBy
        ? { id: populated.verifiedBy._id.toString(), firstName: populated.verifiedBy.firstName ?? '', lastName: populated.verifiedBy.lastName ?? '' }
        : null,
      verifiedAt: doc.verifiedAt,
      verificationRemarks: doc.verificationRemarks,
      remarks: doc.remarks ?? null,
      updatedAt: doc.updatedAt,
    };
  }

  async getActivity(id: string): Promise<GrnActivityEntryDto[]> {
    const exists = await Grn.exists({ _id: id, isDeleted: false });
    if (!exists) {
      throw ApiError.notFound('GRN not found');
    }
    const entries = await ActivityLog.find({ entityType: EntityType.Grn, entityId: id, isDeleted: false })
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
      entityType: EntityType.Grn,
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

  private async recordActivity(grnId: Types.ObjectId, actorId: string, suffix: string): Promise<void> {
    try {
      const actor = await User.findById(actorId).select('firstName lastName').exec();
      const name = actor ? `${actor.firstName} ${actor.lastName}` : 'Someone';
      await ActivityLog.create({
        entityType: EntityType.Grn,
        entityId: grnId,
        action: ActivityAction.StatusChanged,
        description: `${name} ${suffix}`,
        performedBy: actorId,
        status: LogStatus.Success,
      });
    } catch (error) {
      logger.error('Failed to record GRN activity', { grnId: grnId.toString(), error });
    }
  }

  /** Extends the *PO's own* unified lifecycle timeline — see `PurchaseOrdersService`'s class doc comment on this exact contract. */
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
      logger.error('Failed to record purchase order activity for GRN action', { purchaseOrderId: purchaseOrderId.toString(), error });
    }
  }
}
