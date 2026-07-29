import { Types } from 'mongoose';
import { Requirement, type IRequirement } from '@modules/requirements';
import { Quotation, QuotationStatus } from '@modules/quotations';
import { AuditAction, AuditLog, EntityType } from '@shared/database';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ACTIVE_QUOTATION_STATUSES } from './dashboard.constants';
import type {
  DirectorDashboardSummaryDto,
  DirectorPendingRequirementDto,
  DirectorPendingRequirementListDto,
} from './dashboard.dto';
import type { PendingRequirementsFilters } from './dashboard.types';

type PopulatedRef = { _id: Types.ObjectId; name?: string; firstName?: string; lastName?: string };
type PopulatedRequirement = Omit<IRequirement, 'department' | 'requestedBy'> & {
  department: PopulatedRef | null;
  requestedBy: PopulatedRef | null;
};

function startOfToday(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

/**
 * Dashboard module — business logic.
 *
 * Director Dashboard only, for now — a read-only aggregation layer over
 * `Requirement`/`Quotation`/`AuditLog`, never a second source of truth.
 * Every action a Director actually takes (Select/Finalize) stays owned by
 * `QuotationsService` (`quotations:select`/`quotations:finalize`); this
 * module only counts and lists what's already there.
 */
export class DashboardService {
  /**
   * Requirement ids currently "in the Director's queue" — at least one
   * quotation Submitted/Selected/Not Selected, and none Finalized yet.
   * "After Finalize, remove the requirement from Pending" is what the
   * `$nin: [Finalized]` group-filter enforces: the moment any quotation
   * under a requirement is Finalized, that requirement drops out of every
   * count/list this module returns, even if siblings are still sitting in
   * Submitted/Not Selected.
   */
  private async getPendingRequirementIds(actorId: string): Promise<Types.ObjectId[]> {
    const actorObjectId = new Types.ObjectId(actorId);

    const grouped = await Quotation.aggregate<{ _id: Types.ObjectId; statuses: QuotationStatus[] }>([
      {
        $match: {
          isDeleted: false,
          status: { $in: [...ACTIVE_QUOTATION_STATUSES, QuotationStatus.Finalized] },
          $or: [
            {
              status: QuotationStatus.Submitted,
              $or: [
                { 'approvalMatrixSnapshot.director1': null },
                { 'approvalMatrixSnapshot.director1': actorObjectId },
                { 'approvalMatrixSnapshot.director2': actorObjectId },
                { 'approvalMatrixSnapshot.ceo': actorObjectId },
              ]
            },
            {
              status: QuotationStatus.PendingDirectorApproval,
              pendingApproverIds: actorObjectId
            },
            {
              status: QuotationStatus.Selected,
              $or: [
                { 'approvalMatrixSnapshot.director1': actorObjectId },
                { 'approvalMatrixSnapshot.director2': actorObjectId },
                { 'approvalMatrixSnapshot.ceo': actorObjectId },
              ]
            },
            { status: QuotationStatus.Finalized }
          ]
        },
      },
      { $group: { _id: '$requirement', statuses: { $addToSet: '$status' } } },
      { $match: { statuses: { $nin: [QuotationStatus.Finalized] } } },
    ]);
    return grouped.map((group) => group._id);
  }

  async getDirectorSummary(actorId: string): Promise<DirectorDashboardSummaryDto> {
    const todayStart = startOfToday();

    const actorObjectId = new Types.ObjectId(actorId);
    const [pendingRequirementIds, pendingQuotations, waitingForDirectorDecision, approvedToday, rejectedToday] =
      await Promise.all([
        this.getPendingRequirementIds(actorId),
        Quotation.countDocuments({
          isDeleted: false,
          $or: [
            {
              status: QuotationStatus.Submitted,
              $or: [
                { 'approvalMatrixSnapshot.director1': null },
                { 'approvalMatrixSnapshot.director1': actorObjectId },
                { 'approvalMatrixSnapshot.director2': actorObjectId },
                { 'approvalMatrixSnapshot.ceo': actorObjectId },
              ],
            },
            {
              status: QuotationStatus.PendingDirectorApproval,
              pendingApproverIds: actorObjectId,
            },
          ],
        }).exec(),
        Quotation.countDocuments({
          status: QuotationStatus.Selected,
          isDeleted: false,
          $or: [
            { 'approvalMatrixSnapshot.director1': actorObjectId },
            { 'approvalMatrixSnapshot.director2': actorObjectId },
            { 'approvalMatrixSnapshot.ceo': actorObjectId },
          ],
        }).exec(),
        AuditLog.countDocuments({
          entityType: EntityType.Quotation,
          action: AuditAction.StatusChange,
          changes: { $elemMatch: { field: 'status', newValue: QuotationStatus.Finalized } },
          createdAt: { $gte: todayStart },
          isDeleted: false,
        }).exec(),
        AuditLog.countDocuments({
          entityType: EntityType.Quotation,
          action: AuditAction.StatusChange,
          changes: { $elemMatch: { field: 'status', newValue: QuotationStatus.NotSelected } },
          createdAt: { $gte: todayStart },
          isDeleted: false,
        }).exec(),
      ]);

    return {
      pendingRequirements: pendingRequirementIds.length,
      pendingQuotations,
      waitingForDirectorDecision,
      approvedToday,
      rejectedToday,
    };
  }

  async getDirectorPendingRequirements(actorId: string, params: PendingRequirementsFilters): Promise<DirectorPendingRequirementListDto> {
    const pendingRequirementIds = await this.getPendingRequirementIds(actorId);
    const totalItems = pendingRequirementIds.length;
    const skip = getSkip(params.page, params.limit);

    const requirements = (await Requirement.find({ _id: { $in: pendingRequirementIds }, isDeleted: false })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(params.limit)
      .populate([
        { path: 'department', select: 'name' },
        { path: 'requestedBy', select: 'firstName lastName' },
      ])
      .exec()) as unknown as PopulatedRequirement[];

    if (requirements.length === 0) {
      return { items: [], meta: buildPaginationMeta(params.page, params.limit, totalItems) };
    }

    const requirementIds = requirements.map((requirement) => requirement._id);
    const quotations = await Quotation.find({
      requirement: { $in: requirementIds },
      isDeleted: false,
      status: { $in: ACTIVE_QUOTATION_STATUSES },
    })
      .select('_id requirement status')
      .exec();

    const quotationsByRequirement = new Map<string, { id: Types.ObjectId; status: QuotationStatus }[]>();
    for (const quotation of quotations) {
      const key = quotation.requirement.toString();
      const list = quotationsByRequirement.get(key) ?? [];
      list.push({ id: quotation._id, status: quotation.status });
      quotationsByRequirement.set(key, list);
    }

    // Earliest "submitted to Director" audit entry per quotation, folded down to
    // the earliest one per requirement — see `QuotationsService.submitToDirector`.
    const quotationIds = quotations.map((quotation) => quotation._id);
    const submittedAudits = await AuditLog.find({
      entityType: EntityType.Quotation,
      entityId: { $in: quotationIds },
      action: AuditAction.StatusChange,
      changes: { $elemMatch: { field: 'status', newValue: QuotationStatus.Submitted } },
      isDeleted: false,
    })
      .select('entityId createdAt')
      .exec();
    const submittedAtByQuotation = new Map<string, Date>();
    for (const entry of submittedAudits) {
      if (!entry.entityId) continue;
      const key = entry.entityId.toString();
      const existing = submittedAtByQuotation.get(key);
      if (!existing || entry.createdAt < existing) {
        submittedAtByQuotation.set(key, entry.createdAt);
      }
    }

    const items: DirectorPendingRequirementDto[] = requirements.map((requirement) => {
      const key = requirement._id.toString();
      const requirementQuotations = quotationsByRequirement.get(key) ?? [];

      let submittedDate: Date | null = null;
      for (const quotation of requirementQuotations) {
        const submittedAt = submittedAtByQuotation.get(quotation.id.toString());
        if (submittedAt && (!submittedDate || submittedAt < submittedDate)) {
          submittedDate = submittedAt;
        }
      }

      return {
        id: key,
        requirementNumber: requirement.requirementNumber,
        title: requirement.title,
        department: requirement.department
          ? { id: requirement.department._id.toString(), name: requirement.department.name ?? '' }
          : null,
        submittedBy: requirement.requestedBy
          ? {
              id: requirement.requestedBy._id.toString(),
              firstName: requirement.requestedBy.firstName ?? '',
              lastName: requirement.requestedBy.lastName ?? '',
            }
          : null,
        submittedDate,
        quotationCount: requirementQuotations.length,
        status: requirementQuotations.some((quotation) => quotation.status === QuotationStatus.Selected)
          ? 'AWAITING_FINALIZATION'
          : 'AWAITING_SELECTION',
      };
    });

    return { items, meta: buildPaginationMeta(params.page, params.limit, totalItems) };
  }
}
