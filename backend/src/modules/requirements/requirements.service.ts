import type { QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import { Department } from '@modules/departments';
import { User } from '@modules/users';
import { NotificationsService } from '@modules/notifications';
import {
  ApprovalActionStatus,
  AuditAction,
  AuditLog,
  Counter,
  CounterKey,
  EntityType,
  LogStatus,
} from '@shared/database';
import { buildPaginationMeta, getSkip, toDecimal128 } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { formatRequirementNumber } from './requirements.constants';
import type {
  RequirementDetailDto,
  RequirementItemSummaryDto,
  RequirementListResponseDto,
  RequirementSummaryDto,
} from './requirements.dto';
import { Requirement, RequirementStatus, type IRequirement } from './requirements.model';
import { RequirementItem, type IRequirementItem } from './requirement-item.model';
import type { RequirementListFilters } from './requirements.types';
import type {
  CreateRequirementInput,
  RequirementItemInput,
  UpdateRequirementInput,
  UpdateRequirementItemInput,
} from './requirements.validation';

/** Statuses a requirement's own fields/items may still be edited in — "Freely editable while DRAFT; append-only thereafter" from the model's own doc comment, plus `HOD_REJECTED` so a returned requirement can actually be fixed and resubmitted. */
const EDITABLE_STATUSES = new Set<RequirementStatus>([RequirementStatus.Draft, RequirementStatus.HodRejected]);

/** IP/device captured for the audit trail — same shape as `modules/auth`'s own `RequestMeta`, kept local rather than imported so this module has no reason to depend on `modules/auth` beyond what it already needs. Every field optional: a caller that has no request context (nothing outside this module's own controller) can simply omit it. */
export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toItemDto(doc: IRequirementItem): RequirementItemSummaryDto {
  return {
    id: doc._id.toString(),
    itemName: doc.itemName,
    description: doc.description,
    category: doc.category,
    quantity: doc.quantity,
    unit: doc.unit,
    estimatedUnitPrice: doc.estimatedUnitPrice ? Number(doc.estimatedUnitPrice.toString()) : null,
    specifications: Object.fromEntries(doc.specifications ?? new Map()),
  };
}

interface PopulatedRequirement extends Omit<IRequirement, 'department' | 'requestedBy' | 'hodApproval' | 'company' | 'branch'> {
  company: { _id: Types.ObjectId; name: string } | null;
  branch: { _id: Types.ObjectId; name: string } | null;
  department: { _id: Types.ObjectId; name: string } | null;
  requestedBy:
    | {
        _id: Types.ObjectId;
        firstName: string;
        lastName: string;
        employeeId: string | null;
        email: string;
        role: { code: string; name: string };
      }
    | null;
  hodApproval: IRequirement['hodApproval'] & {
    user: { _id: Types.ObjectId; firstName: string; lastName: string } | null;
  };
}

function toSummaryDto(doc: PopulatedRequirement): RequirementSummaryDto {
  return {
    id: doc._id.toString(),
    requirementNumber: doc.requirementNumber,
    title: doc.title,
    status: doc.status,
    priority: doc.priority,
    company: doc.company ? { id: doc.company._id.toString(), name: doc.company.name } : null,
    branch: doc.branch ? { id: doc.branch._id.toString(), name: doc.branch.name } : null,
    department: doc.department ? { id: doc.department._id.toString(), name: doc.department.name } : null,
    requiredByDate: doc.requiredByDate,
    createdAt: doc.createdAt,
  };
}

function toDetailDto(doc: PopulatedRequirement, items: IRequirementItem[]): RequirementDetailDto {
  return {
    ...toSummaryDto(doc),
    description: doc.description,
    requestedBy: doc.requestedBy
      ? {
          id: doc.requestedBy._id.toString(),
          firstName: doc.requestedBy.firstName,
          lastName: doc.requestedBy.lastName,
          employeeId: doc.requestedBy.employeeId,
          email: doc.requestedBy.email,
          role: doc.requestedBy.role,
        }
      : null,
    estimatedBudget: doc.estimatedBudget ? Number(doc.estimatedBudget.toString()) : null,
    quotationValidityDays: doc.quotationValidityDays,
    submittedAt: doc.submittedAt,
    hodApproval: {
      status: doc.hodApproval.status,
      user: doc.hodApproval.user
        ? { id: doc.hodApproval.user._id.toString(), firstName: doc.hodApproval.user.firstName, lastName: doc.hodApproval.user.lastName }
        : null,
      remarks: doc.hodApproval.remarks,
      actionedAt: doc.hodApproval.actionedAt,
    },
    items: items.map(toItemDto),
  };
}

const DETAIL_POPULATE = [
  { path: 'company', select: 'name' },
  { path: 'branch', select: 'name' },
  { path: 'department', select: 'name' },
  {
    path: 'requestedBy',
    select: 'firstName lastName employeeId email role',
    populate: { path: 'role', select: 'code name' },
  },
  { path: 'hodApproval.user', select: 'firstName lastName' },
];

/**
 * Requirements module — business logic.
 *
 * Framework-agnostic (no `req`/`res`). Owns the requirement lifecycle:
 * draft -> submit -> HOD approve/return -> approved. What happens *after*
 * approval (vendor invitation, quotation collection) is deliberately not
 * automated here — `QuotationsService` already handles its own
 * `VendorSubmission` bootstrapping independently; wiring a Requirement's
 * own status forward into `QUOTATION_COLLECTION` etc. is left for when
 * that becomes a real, separately-tracked need (see the module's own
 * `DATABASE_ARCHITECTURE.md` note — out of scope for "complete the
 * quotation module," which is about quotations, not requirement
 * lifecycle automation beyond HOD approval).
 */
export class RequirementsService {
  private readonly notificationsService = new NotificationsService();

  async list(filters: RequirementListFilters): Promise<RequirementListResponseDto> {
    const filter: QueryFilter<IRequirement> = { isDeleted: false };
    if (filters.status) {
      filter.status = filters.status;
    }
    if (filters.priority) {
      filter.priority = filters.priority;
    }
    if (filters.department) {
      filter.department = filters.department;
    }
    if (filters.requestedBy) {
      filter.requestedBy = filters.requestedBy;
    }
    if (filters.pendingApprovalFor) {
      filter.status = RequirementStatus.PendingHodApproval;
      filter['hodApproval.user'] = filters.pendingApprovalFor;
    }
    if (filters.search) {
      const regex = new RegExp(escapeRegExp(filters.search), 'i');
      filter.$or = [{ title: regex }, { requirementNumber: regex }];
    }

    const skip = getSkip(filters.page, filters.limit);

    const [docs, totalItems] = await Promise.all([
      Requirement.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(filters.limit)
        .populate(DETAIL_POPULATE)
        .exec(),
      Requirement.countDocuments(filter).exec(),
    ]);

    return {
      items: (docs as unknown as PopulatedRequirement[]).map(toSummaryDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
    };
  }

  async getById(id: string): Promise<RequirementDetailDto> {
    const doc = await Requirement.findOne({ _id: id, isDeleted: false }).populate(DETAIL_POPULATE).exec();
    if (!doc) {
      throw ApiError.notFound('Requirement not found');
    }
    const items = await RequirementItem.find({ requirement: doc._id, isDeleted: false }).exec();
    return toDetailDto(doc as unknown as PopulatedRequirement, items);
  }

  /**
   * "Smart Requirement Creation": company/branch/department/requestedBy/
   * createdBy are never taken from client input — every one of them is
   * derived from the authenticated actor's own (freshly-read) `User`
   * record, matching `resolveActorProfile`'s own doc comment. A
   * department-less actor (a role the seed never assigns one to) cannot
   * create a requirement at all — mirrors the existing "no HOD assigned"
   * guard in `submit()`.
   */
  async create(actorId: string, input: CreateRequirementInput, meta: RequestMeta = {}): Promise<RequirementDetailDto> {
    const profile = await this.resolveActorProfile(actorId);

    const year = new Date().getFullYear();
    const seq = await Counter.getNextSequence(CounterKey.Requirement, year);
    const requirementNumber = formatRequirementNumber(year, seq);

    const doc = await Requirement.create({
      company: profile.company,
      branch: profile.branch,
      requirementNumber,
      title: input.title,
      description: input.description ?? null,
      department: profile.department,
      requestedBy: actorId,
      ...(input.priority ? { priority: input.priority } : {}),
      requiredByDate: input.requiredByDate ?? null,
      estimatedBudget: input.estimatedBudget !== undefined && input.estimatedBudget !== null ? toDecimal128(input.estimatedBudget) : null,
      ...(input.quotationValidityDays ? { quotationValidityDays: input.quotationValidityDays } : {}),
      createdBy: actorId,
    });

    await RequirementItem.insertMany(
      input.items.map((item) => this.buildItemDoc(doc._id, item, actorId)),
    );

    await this.audit(AuditAction.Create, doc._id, actorId, [], meta);

    try {
      await this.notificationsService.notifyRequirementCreated(actorId, doc._id.toString(), doc.title);
    } catch (error) {
      logger.error('Failed to send "requirement created" notification', { requirementId: doc._id.toString(), error });
    }

    return this.getById(doc._id.toString());
  }

  async update(actorId: string, id: string, input: UpdateRequirementInput, meta: RequestMeta = {}): Promise<RequirementDetailDto> {
    const doc = await Requirement.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Requirement not found');
    }
    this.assertEditable(doc);

    if (input.title !== undefined) doc.title = input.title;
    if (input.description !== undefined) doc.description = input.description;
    if (input.department !== undefined) {
      const department = await Department.findOne({ _id: input.department, isDeleted: false }).exec();
      if (!department) {
        throw ApiError.badRequest('Selected department was not found');
      }
      doc.department = department._id;
    }
    if (input.priority !== undefined) doc.priority = input.priority;
    if (input.requiredByDate !== undefined) doc.requiredByDate = input.requiredByDate;
    if (input.estimatedBudget !== undefined) {
      doc.estimatedBudget = input.estimatedBudget !== null ? toDecimal128(input.estimatedBudget) : null;
    }
    if (input.quotationValidityDays !== undefined) doc.quotationValidityDays = input.quotationValidityDays;

    // A requirement returned by the HOD goes back to DRAFT the moment the
    // requester touches it — resubmitting is then an explicit, separate
    // action, not implied by editing.
    if (doc.status === RequirementStatus.HodRejected) {
      doc.status = RequirementStatus.Draft;
    }

    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Update, doc._id, actorId, [], meta);

    return this.getById(id);
  }

  async addItem(actorId: string, requirementId: string, input: RequirementItemInput): Promise<RequirementDetailDto> {
    const doc = await Requirement.findOne({ _id: requirementId, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Requirement not found');
    }
    this.assertEditable(doc);

    await RequirementItem.create(this.buildItemDoc(doc._id, input, actorId));
    return this.getById(requirementId);
  }

  async updateItem(
    actorId: string,
    requirementId: string,
    itemId: string,
    input: UpdateRequirementItemInput,
  ): Promise<RequirementDetailDto> {
    const doc = await Requirement.findOne({ _id: requirementId, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Requirement not found');
    }
    this.assertEditable(doc);

    const item = await RequirementItem.findOne({ _id: itemId, requirement: doc._id, isDeleted: false }).exec();
    if (!item) {
      throw ApiError.notFound('Requirement item not found');
    }

    if (input.itemName !== undefined) item.itemName = input.itemName;
    if (input.description !== undefined) item.description = input.description ?? null;
    if (input.category !== undefined) item.category = input.category ?? null;
    if (input.quantity !== undefined) item.quantity = input.quantity;
    if (input.unit !== undefined) item.unit = input.unit;
    if (input.estimatedUnitPrice !== undefined) {
      item.estimatedUnitPrice = input.estimatedUnitPrice !== null && input.estimatedUnitPrice !== undefined ? toDecimal128(input.estimatedUnitPrice) : null;
    }
    if (input.specifications !== undefined) {
      item.specifications = new Map(Object.entries(input.specifications ?? {}));
    }
    item.updatedBy = new Types.ObjectId(actorId);
    await item.save();

    return this.getById(requirementId);
  }

  async deleteItem(actorId: string, requirementId: string, itemId: string): Promise<RequirementDetailDto> {
    const doc = await Requirement.findOne({ _id: requirementId, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Requirement not found');
    }
    this.assertEditable(doc);

    const remainingCount = await RequirementItem.countDocuments({
      requirement: doc._id,
      isDeleted: false,
      _id: { $ne: itemId },
    }).exec();
    if (remainingCount === 0) {
      throw ApiError.badRequest('A requirement must have at least one item');
    }

    const item = await RequirementItem.findOne({ _id: itemId, requirement: doc._id, isDeleted: false }).exec();
    if (!item) {
      throw ApiError.notFound('Requirement item not found');
    }
    item.isDeleted = true;
    item.deletedAt = new Date();
    item.deletedBy = new Types.ObjectId(actorId);
    await item.save();

    return this.getById(requirementId);
  }

  /** DRAFT/HOD_REJECTED -> PENDING_HOD_APPROVAL. Routes to the requirement's own department's `hod` — a requirement for a department with no HOD assigned yet cannot be submitted, matching `Department.hod` being the only approver source of truth this module has (no separate approval-matrix concept for requirements, unlike quotations). */
  async submit(actorId: string, id: string, meta: RequestMeta = {}): Promise<RequirementDetailDto> {
    const doc = await Requirement.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Requirement not found');
    }
    if (doc.status !== RequirementStatus.Draft && doc.status !== RequirementStatus.HodRejected) {
      throw ApiError.badRequest('Only a draft or returned requirement can be submitted');
    }
    if (String(doc.requestedBy) !== actorId) {
      throw ApiError.forbidden('Only the requester can submit this requirement');
    }

    const itemCount = await RequirementItem.countDocuments({ requirement: doc._id, isDeleted: false }).exec();
    if (itemCount === 0) {
      throw ApiError.badRequest('A requirement must have at least one item before it can be submitted');
    }

    const department = await Department.findOne({ _id: doc.department, isDeleted: false }).exec();
    if (!department?.hod) {
      throw ApiError.badRequest('This department has no HOD assigned — ask an admin to set one before submitting');
    }

    doc.status = RequirementStatus.PendingHodApproval;
    doc.submittedAt = new Date();
    doc.hodApproval = {
      status: ApprovalActionStatus.Pending,
      user: department.hod,
      remarks: null,
      actionedAt: null,
    };
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: RequirementStatus.Draft, newValue: RequirementStatus.PendingHodApproval },
    ], meta);

    try {
      await this.notificationsService.notifyRequirementSubmitted(actorId, doc._id.toString(), doc.title);
      await this.notificationsService.notifyRequirementApprovalPending(
        department.hod.toString(),
        doc._id.toString(),
        doc.title,
      );
    } catch (error) {
      logger.error('Failed to send requirement-submitted notifications', { requirementId: doc._id.toString(), error });
    }

    return this.getById(id);
  }

  async approve(actorId: string, id: string, meta: RequestMeta = {}): Promise<RequirementDetailDto> {
    const doc = await this.assertPendingApprovalBy(actorId, id);

    doc.status = RequirementStatus.Approved;
    doc.hodApproval.status = ApprovalActionStatus.Approved;
    doc.hodApproval.actionedAt = new Date();
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Approve, doc._id, actorId, [
      { field: 'status', oldValue: RequirementStatus.PendingHodApproval, newValue: RequirementStatus.Approved },
    ], meta);

    try {
      const approver = await User.findById(actorId).select('firstName lastName').lean().exec();
      const approverName = approver ? `${approver.firstName} ${approver.lastName}` : 'your HOD';
      await this.notificationsService.notifyRequirementApproved(
        doc.requestedBy.toString(),
        doc._id.toString(),
        doc.title,
        approverName,
      );
    } catch (error) {
      logger.error('Failed to send "requirement approved" notification', { requirementId: doc._id.toString(), error });
    }

    return this.getById(id);
  }

  async reject(actorId: string, id: string, remarks: string, meta: RequestMeta = {}): Promise<RequirementDetailDto> {
    const doc = await this.assertPendingApprovalBy(actorId, id);

    doc.status = RequirementStatus.HodRejected;
    doc.hodApproval.status = ApprovalActionStatus.Rejected;
    doc.hodApproval.remarks = remarks;
    doc.hodApproval.actionedAt = new Date();
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Reject, doc._id, actorId, [
      { field: 'status', oldValue: RequirementStatus.PendingHodApproval, newValue: RequirementStatus.HodRejected },
    ], meta);

    try {
      const approver = await User.findById(actorId).select('firstName lastName').lean().exec();
      const approverName = approver ? `${approver.firstName} ${approver.lastName}` : 'your HOD';
      await this.notificationsService.notifyRequirementReturned(
        doc.requestedBy.toString(),
        doc._id.toString(),
        doc.title,
        approverName,
      );
    } catch (error) {
      logger.error('Failed to send "requirement returned" notification', { requirementId: doc._id.toString(), error });
    }

    return this.getById(id);
  }

  private buildItemDoc(requirementId: Types.ObjectId, input: RequirementItemInput, actorId: string) {
    return {
      requirement: requirementId,
      itemName: input.itemName,
      description: input.description ?? null,
      category: input.category ?? null,
      quantity: input.quantity,
      unit: input.unit,
      estimatedUnitPrice: input.estimatedUnitPrice !== undefined && input.estimatedUnitPrice !== null ? toDecimal128(input.estimatedUnitPrice) : null,
      specifications: new Map(Object.entries(input.specifications ?? {})),
      createdBy: actorId,
    };
  }

  /**
   * "Smart Requirement Creation" — the acting user's own `company`/
   * `branch`/`department` are read fresh from the DB (the JWT's own
   * `departmentId` claim is not trusted here; it can only go stale
   * between issuance and an admin reassigning someone's department).
   * Every field a requirement inherits from its creator ultimately flows
   * through this one method. Throws if the actor has no department —
   * `requirements:create` is only ever granted to Department User/HOD
   * (see `database/seed/seedConstants.ts`), both of which the `User`
   * model's own doc comment says must have one.
   */
  private async resolveActorProfile(
    actorId: string,
  ): Promise<{ company: Types.ObjectId; branch: Types.ObjectId | null; department: Types.ObjectId }> {
    const actor = await User.findById(actorId).select('company branch department').lean().exec();
    if (!actor) {
      throw ApiError.unauthorized();
    }
    if (!actor.department) {
      throw ApiError.badRequest('Your account has no department assigned — contact an administrator');
    }
    return { company: actor.company, branch: actor.branch, department: actor.department };
  }

  private assertEditable(doc: IRequirement): void {
    if (!EDITABLE_STATUSES.has(doc.status)) {
      throw ApiError.badRequest('This requirement can no longer be edited in its current status');
    }
  }

  private async assertPendingApprovalBy(actorId: string, id: string) {
    const doc = await Requirement.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Requirement not found');
    }
    if (doc.status !== RequirementStatus.PendingHodApproval) {
      throw ApiError.badRequest('This requirement is not awaiting approval');
    }
    if (!doc.hodApproval.user || doc.hodApproval.user.toString() !== actorId) {
      throw ApiError.forbidden('Only the assigned HOD can decide on this requirement');
    }
    return doc;
  }

  private async audit(
    action: AuditAction,
    entityId: Types.ObjectId,
    actorId: string,
    changes: { field: string; oldValue: unknown; newValue: unknown }[],
    meta: RequestMeta = {},
  ): Promise<void> {
    await AuditLog.create({
      entityType: EntityType.Requirement,
      entityId,
      action,
      changes,
      performedBy: actorId,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      status: LogStatus.Success,
    });
  }
}
