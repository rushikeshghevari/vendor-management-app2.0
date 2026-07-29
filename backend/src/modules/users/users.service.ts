import crypto from 'node:crypto';
import type { HydratedDocument, QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import { Role as RoleModel, type IRole } from '@modules/auth';
import { Department, type IBranch, type ICompany, type IDepartment } from '@modules/departments';
import { NotificationsService } from '@modules/notifications';
import { logger } from '@shared/logger';
import {
  AuditAction,
  AuditLog,
  Counter,
  CounterKey,
  EntityType,
  LogStatus,
  RecordStatus,
  type IFieldChange,
} from '@shared/database';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { hashPassword } from '@shared/security';
import type { Role as RoleCode } from '@shared/constants';
import {
  DEFAULT_USER_SORT_FIELD,
  DEPARTMENT_REQUIRED_ROLE_CODES,
  EMPLOYEE_ID_PREFIX,
  EMPLOYEE_ID_SEQUENCE_LENGTH,
  TEMPORARY_PASSWORD_LENGTH,
} from './users.constants';
import type {
  CreateUserResponseDto,
  ResetPasswordResponseDto,
  RoleOptionDto,
  UserListResponseDto,
  UserResponseDto,
} from './users.dto';
import { User, type IUser } from './users.model';
import type { UserListFilters } from './users.types';
import type { CreateUserInput, UpdateUserInput } from './users.validation';

const ROLE_POPULATE = { path: 'role', select: 'name code' } as const;
const DEPARTMENT_POPULATE = { path: 'department', select: 'name code' } as const;
const COMPANY_POPULATE = { path: 'company', select: 'name' } as const;
const BRANCH_POPULATE = { path: 'branch', select: 'name' } as const;
const USER_DETAIL_POPULATE = [ROLE_POPULATE, DEPARTMENT_POPULATE, COMPANY_POPULATE, BRANCH_POPULATE];

/** `User.role`/`User.department`/`User.company`/`User.branch` populated with just the fields the API exposes — same pattern as `departments.service.ts`'s `PopulatedDepartment`. */
type PopulatedUser = Omit<IUser, 'role' | 'department' | 'company' | 'branch'> & {
  role: Pick<IRole, 'name' | 'code'> & { _id: Types.ObjectId };
  department: (Pick<IDepartment, 'name' | 'code'> & { _id: Types.ObjectId }) | null;
  company: Pick<ICompany, 'name'> & { _id: Types.ObjectId };
  branch: (Pick<IBranch, 'name'> & { _id: Types.ObjectId }) | null;
};

function isDuplicateKeyError(
  error: unknown,
): error is { code: 11000; keyPattern?: Record<string, unknown> } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Generates a random password that already satisfies the password policy (min length, upper/lower, digit, special char) — see `auth.validation.ts`'s `newPasswordSchema` for the rule this mirrors. */
function generateTemporaryPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*';
  const all = upper + lower + digits + special;
  const pick = (chars: string): string => chars[crypto.randomInt(chars.length)] as string;

  const required = [pick(upper), pick(lower), pick(digits), pick(special)];
  const rest = Array.from({ length: TEMPORARY_PASSWORD_LENGTH - required.length }, () =>
    pick(all),
  );
  const combined = [...required, ...rest];

  for (let i = combined.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [combined[i], combined[j]] = [combined[j] as string, combined[i] as string];
  }

  return combined.join('');
}

function toResponseDto(doc: PopulatedUser): UserResponseDto {
  return {
    id: doc._id.toString(),
    employeeId: doc.employeeId,
    firstName: doc.firstName,
    lastName: doc.lastName,
    email: doc.email,
    phone: doc.phone,
    company: { id: doc.company._id.toString(), name: doc.company.name },
    branch: doc.branch ? { id: doc.branch._id.toString(), name: doc.branch.name } : null,
    department: doc.department
      ? { id: doc.department._id.toString(), name: doc.department.name, code: doc.department.code }
      : null,
    role: { id: doc.role._id.toString(), name: doc.role.name, code: doc.role.code },
    designation: doc.designation,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Users module — business logic.
 *
 * Framework-agnostic: no `req`/`res` here, only called from
 * `users.controller.ts`. Every read/write is scoped to the acting user's
 * own `company`, same reasoning as `departments.service.ts`. There is no
 * hard delete — `updateStatus` (soft status) is the only removal path.
 */
export class UsersService {
  private readonly notificationsService = new NotificationsService();

  async list(actorId: string, filters: UserListFilters): Promise<UserListResponseDto> {
    const company = await this.resolveActorCompany(actorId);

    const filter: QueryFilter<IUser> = { company, isDeleted: false };
    if (filters.status) {
      filter.status = filters.status;
    }
    if (filters.department) {
      filter.department = new Types.ObjectId(filters.department);
    }
    if (filters.role) {
      filter.role = new Types.ObjectId(filters.role);
    }
    if (filters.search) {
      const regex = new RegExp(escapeRegExp(filters.search), 'i');
      filter.$or = [{ firstName: regex }, { lastName: regex }, { employeeId: regex }, { email: regex }];
    }

    const sortField = filters.sortBy ?? DEFAULT_USER_SORT_FIELD;
    const sortDirection = filters.sortBy ? (filters.sortOrder === 'asc' ? 1 : -1) : 1;
    const skip = getSkip(filters.page, filters.limit);

    const [docs, totalItems] = await Promise.all([
      User.find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .populate(USER_DETAIL_POPULATE)
        .exec(),
      User.countDocuments(filter).exec(),
    ]);

    return {
      items: (docs as unknown as PopulatedUser[]).map(toResponseDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
    };
  }

  async getById(actorId: string, id: string): Promise<UserResponseDto> {
    const company = await this.resolveActorCompany(actorId);

    const doc = await User.findOne({ _id: id, company, isDeleted: false })
      .populate(USER_DETAIL_POPULATE)
      .exec();

    if (!doc) {
      throw ApiError.notFound('User not found');
    }

    return toResponseDto(doc as unknown as PopulatedUser);
  }

  async listRoles(): Promise<RoleOptionDto[]> {
    // Roles aren't company-scoped (see `role.model.ts`) — the same catalog applies everywhere.
    const roles = await RoleModel.find({ isDeleted: false, status: RecordStatus.Active })
      .select('name code')
      .sort({ name: 1 })
      .exec();

    return roles.map((role) => ({ id: role._id.toString(), name: role.name, code: role.code }));
  }

  async create(actorId: string, input: CreateUserInput): Promise<CreateUserResponseDto> {
    const company = await this.resolveActorCompany(actorId);
    const role = await this.resolveRole(input.role);
    const department = await this.resolveDepartment(company, input.department ?? null, role.code);

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    const employeeId = await this.generateEmployeeId();

    let doc: HydratedDocument<IUser>;
    try {
      doc = await User.create({
        company,
        employeeId,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        role: role._id,
        department,
        designation: input.designation ?? null,
        // The admin never chooses this password — it's system-generated
        // and single-use by design, so the account is born requiring a
        // real one before it can reach anything else.
        mustChangePassword: true,
        temporaryPasswordIssuedAt: new Date(),
        createdBy: actorId,
      });
    } catch (error) {
      throw this.translateWriteError(error);
    }

    await this.audit(AuditAction.Create, doc._id, actorId, []);

    // Best-effort — a notification failure must never fail user creation
    // itself, so this is isolated from the rest of the method.
    try {
      await this.notificationsService.notifyUserCreated(doc._id.toString(), doc.employeeId);
    } catch (error) {
      logger.error('Failed to send "user created" notification', { userId: doc._id.toString(), error });
    }

    const populated = (await doc.populate(USER_DETAIL_POPULATE)) as unknown as PopulatedUser;
    return { user: toResponseDto(populated), temporaryPassword };
  }

  async update(actorId: string, id: string, input: UpdateUserInput): Promise<UserResponseDto> {
    const company = await this.resolveActorCompany(actorId);

    const doc = await User.findOne({ _id: id, company, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('User not found');
    }

    const changes: IFieldChange[] = [];
    const applyChange = (field: string, oldValue: unknown, newValue: unknown): void => {
      if (String(oldValue) !== String(newValue)) {
        changes.push({ field, oldValue, newValue });
      }
    };

    let newRole: HydratedDocument<IRole> | null = null;
    if (input.role !== undefined) {
      newRole = await this.resolveRole(input.role);
    }
    const effectiveRoleCode = newRole ? newRole.code : await this.getRoleCode(doc.role);

    let newDepartment = doc.department;
    if (input.department !== undefined) {
      newDepartment = await this.resolveDepartment(company, input.department, effectiveRoleCode);
    } else if (newRole) {
      this.assertDepartmentRequirement(effectiveRoleCode, doc.department);
    }

    if (input.firstName !== undefined) {
      applyChange('firstName', doc.firstName, input.firstName);
      doc.firstName = input.firstName;
    }
    if (input.lastName !== undefined) {
      applyChange('lastName', doc.lastName, input.lastName);
      doc.lastName = input.lastName;
    }
    if (input.phone !== undefined) {
      applyChange('phone', doc.phone, input.phone);
      doc.phone = input.phone;
    }
    if (input.designation !== undefined) {
      applyChange('designation', doc.designation, input.designation);
      doc.designation = input.designation;
    }
    if (input.status !== undefined) {
      applyChange('status', doc.status, input.status);
      doc.status = input.status;
    }
    if (newRole) {
      applyChange('role', doc.role, newRole._id);
      doc.role = newRole._id;
    }
    if (input.department !== undefined) {
      applyChange('department', doc.department, newDepartment);
      doc.department = newDepartment;
    }

    doc.updatedBy = new Types.ObjectId(actorId);

    const isStatusOnlyChange = changes.length === 1 && changes[0]?.field === 'status';

    try {
      await doc.save();
    } catch (error) {
      throw this.translateWriteError(error);
    }

    if (changes.length > 0) {
      await this.audit(
        isStatusOnlyChange ? AuditAction.StatusChange : AuditAction.Update,
        doc._id,
        actorId,
        changes,
      );
    }

    const populated = (await doc.populate(USER_DETAIL_POPULATE)) as unknown as PopulatedUser;
    return toResponseDto(populated);
  }

  async updateStatus(actorId: string, id: string, status: RecordStatus): Promise<UserResponseDto> {
    return this.update(actorId, id, { status });
  }

  async resetPassword(actorId: string, id: string): Promise<ResetPasswordResponseDto> {
    const company = await this.resolveActorCompany(actorId);

    const doc = await User.findOne({ _id: id, company, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('User not found');
    }

    const temporaryPassword = generateTemporaryPassword();
    doc.passwordHash = await hashPassword(temporaryPassword);
    // Same reasoning as `auth.service.ts`'s self-service changePassword —
    // every existing session becomes invalid, admin-triggered or not.
    doc.sessions = [];
    doc.failedLoginAttempts = 0;
    doc.lockUntil = null;
    // Same as a brand-new account: this password is system-generated and
    // must be replaced before the user can reach anything else.
    doc.mustChangePassword = true;
    doc.temporaryPasswordIssuedAt = new Date();
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await AuditLog.create({
      entityType: EntityType.User,
      entityId: doc._id,
      action: AuditAction.PasswordChange,
      performedBy: actorId,
      status: LogStatus.Success,
    });

    return { temporaryPassword };
  }

  private async resolveActorCompany(actorId: string): Promise<Types.ObjectId> {
    const actor = await User.findById(actorId).select('company').lean().exec();
    if (!actor) {
      throw ApiError.unauthorized();
    }
    return actor.company;
  }

  /** `EMP0001`, `EMP0002`, ... — atomically sequenced via the shared `Counter` (a single global sequence, matching `employeeId`'s own global-not-per-company unique index in `users.model.ts`). Immutable once assigned: `updateUserSchema` has no `employeeId` field at all. */
  private async generateEmployeeId(): Promise<string> {
    const seq = await Counter.getNextSequence(CounterKey.User);
    return `${EMPLOYEE_ID_PREFIX}${String(seq).padStart(EMPLOYEE_ID_SEQUENCE_LENGTH, '0')}`;
  }

  private async resolveRole(roleId: string): Promise<HydratedDocument<IRole>> {
    const role = await RoleModel.findOne({
      _id: roleId,
      isDeleted: false,
      status: RecordStatus.Active,
    }).exec();
    if (!role) {
      throw ApiError.badRequest('Selected role was not found');
    }
    return role;
  }

  private async getRoleCode(roleId: Types.ObjectId): Promise<RoleCode> {
    const role = await RoleModel.findById(roleId).select('code').lean().exec();
    if (!role) {
      throw ApiError.internal('Assigned role no longer exists');
    }
    return role.code;
  }

  private assertDepartmentRequirement(
    roleCode: RoleCode,
    departmentValue: Types.ObjectId | string | null,
  ): void {
    if (DEPARTMENT_REQUIRED_ROLE_CODES.includes(roleCode) && !departmentValue) {
      throw ApiError.badRequest('Department is required for this role');
    }
  }

  private async resolveDepartment(
    company: Types.ObjectId,
    departmentId: string | null,
    roleCode: RoleCode,
  ): Promise<Types.ObjectId | null> {
    this.assertDepartmentRequirement(roleCode, departmentId);
    if (!departmentId) {
      return null;
    }
    const exists = await Department.exists({ _id: departmentId, company, isDeleted: false });
    if (!exists) {
      throw ApiError.badRequest('Selected department was not found');
    }
    return new Types.ObjectId(departmentId);
  }

  /** Only duplicate-key violations are translated into a meaningful `ApiError` here — anything else is rethrown as-is so `errorMiddleware` reports it as the unexpected 500 it actually is. */
  private translateWriteError(error: unknown): unknown {
    if (isDuplicateKeyError(error)) {
      const field = Object.keys(error.keyPattern ?? {})[0];
      if (field === 'email') {
        return ApiError.conflict('A user with this email already exists');
      }
      if (field === 'employeeId') {
        return ApiError.conflict('A user with this employee ID already exists');
      }
      return ApiError.conflict('User already exists');
    }
    return error;
  }

  private async audit(
    action: AuditAction,
    entityId: Types.ObjectId,
    actorId: string,
    changes: IFieldChange[],
  ): Promise<void> {
    await AuditLog.create({
      entityType: EntityType.User,
      entityId,
      action,
      changes,
      performedBy: actorId,
      status: LogStatus.Success,
    });
  }
}
