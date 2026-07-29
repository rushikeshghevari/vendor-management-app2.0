// Mongoose 9 renamed `FilterQuery` to `QueryFilter`.
import type { HydratedDocument, QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import { User, type IUser } from '@modules/users';
import {
  AuditAction,
  AuditLog,
  Counter,
  CounterKey,
  EntityType,
  LogStatus,
  type IFieldChange,
  type RecordStatus,
} from '@shared/database';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import {
  DEFAULT_DEPARTMENT_SORT_FIELD,
  DEPARTMENT_CODE_FALLBACK_PREFIX,
  DEPARTMENT_CODE_FALLBACK_SEQUENCE_LENGTH,
  DEPARTMENT_CODE_MAX_SUFFIX,
  DEPARTMENT_CODE_REGEX,
  DEPARTMENT_CODE_STOPWORDS,
  DEPARTMENT_CODE_SUFFIX_LENGTH,
} from './departments.constants';
import type { DepartmentListResponseDto, DepartmentResponseDto } from './departments.dto';
import { Department, type IDepartment } from './departments.model';
import type { DepartmentListFilters } from './departments.types';
import type { CreateDepartmentInput, UpdateDepartmentInput } from './departments.validation';

/**
 * Derives a short mnemonic from a department name: initials for
 * multi-word names (`"Human Resources"` -> `"HR"`, `"Information
 * Technology"` -> `"IT"`), the first three letters for single-word names
 * (`"Purchase"` -> `"PUR"`, `"Administration"` -> `"ADM"`). Returns `null`
 * when the name yields nothing regex-valid (e.g. purely numeric/symbolic),
 * which sends `generateDepartmentCode` to the `DEPT0001` fallback instead.
 */
function deriveDepartmentCodeBase(name: string): string | null {
  const words = name
    .split(/[\s\-_/]+/)
    .map((word) => word.replace(/[^a-zA-Z]/g, ''))
    .filter((word) => word.length > 0 && !DEPARTMENT_CODE_STOPWORDS.has(word.toLowerCase()));

  if (words.length === 0) {
    return null;
  }

  const base =
    words.length === 1
      ? (words[0] as string).slice(0, 3).toUpperCase()
      : words
          .map((word) => word[0])
          .join('')
          .toUpperCase()
          .slice(0, 6);

  return DEPARTMENT_CODE_REGEX.test(base) ? base : null;
}

const HOD_POPULATE = { path: 'hod', select: 'firstName lastName email' } as const;

/** `Department.hod` populated with the `User` fields the API actually exposes — same pattern as `auth.service.ts`'s `AuthUser`. */
type PopulatedDepartment = Omit<IDepartment, 'hod'> & {
  hod: (Pick<IUser, 'firstName' | 'lastName' | 'email'> & { _id: Types.ObjectId }) | null;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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

function toResponseDto(doc: PopulatedDepartment): DepartmentResponseDto {
  return {
    id: doc._id.toString(),
    name: doc.name,
    code: doc.code,
    description: doc.description,
    hod: doc.hod
      ? {
          id: doc.hod._id.toString(),
          firstName: doc.hod.firstName,
          lastName: doc.hod.lastName,
          email: doc.hod.email,
        }
      : null,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Departments module — business logic.
 *
 * Framework-agnostic: no `req`/`res` here, only called from
 * `departments.controller.ts`. Every read/write is scoped to the acting
 * user's own `company` (resolved via `User.company`, since the JWT payload
 * doesn't carry it — see `middlewares/auth.middleware.ts`) rather than a
 * hardcoded single-tenant assumption, so this stays correct if a second
 * company is ever seeded.
 */
export class DepartmentsService {
  async list(actorId: string, filters: DepartmentListFilters): Promise<DepartmentListResponseDto> {
    const company = await this.resolveActorCompany(actorId);

    const filter: QueryFilter<IDepartment> = { company, isDeleted: false };
    if (filters.status) {
      filter.status = filters.status;
    }
    if (filters.search) {
      const regex = new RegExp(escapeRegExp(filters.search), 'i');
      filter.$or = [{ name: regex }, { code: regex }];
    }

    // No explicit `sortBy` means "the default alphabetical view" — that
    // stays ascending regardless of `sortOrder`'s own default (desc, tuned
    // for other modules' "newest first" lists), since an A-Z department
    // directory is what a "premium list screen" actually needs unsorted.
    const sortField = filters.sortBy ?? DEFAULT_DEPARTMENT_SORT_FIELD;
    const sortDirection = filters.sortBy ? (filters.sortOrder === 'asc' ? 1 : -1) : 1;
    const skip = getSkip(filters.page, filters.limit);

    const [docs, totalItems] = await Promise.all([
      Department.find(filter)
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .populate(HOD_POPULATE)
        .exec(),
      Department.countDocuments(filter).exec(),
    ]);

    return {
      items: (docs as unknown as PopulatedDepartment[]).map(toResponseDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
    };
  }

  async getById(actorId: string, id: string): Promise<DepartmentResponseDto> {
    const company = await this.resolveActorCompany(actorId);

    const doc = await Department.findOne({ _id: id, company, isDeleted: false })
      .populate(HOD_POPULATE)
      .exec();

    if (!doc) {
      throw ApiError.notFound('Department not found');
    }

    return toResponseDto(doc as unknown as PopulatedDepartment);
  }

  async create(actorId: string, input: CreateDepartmentInput): Promise<DepartmentResponseDto> {
    const company = await this.resolveActorCompany(actorId);
    const hod = await this.resolveHod(company, input.hod);

    // Bounded retry: `generateDepartmentCode` checks existing codes before
    // returning one, but that check-then-insert has a race window under
    // true concurrency. If two requests land on the same candidate, the
    // unique `{company, code}` index rejects the second insert with a
    // duplicate-key error — regenerate (which will now see the row the
    // other request just committed) and try again, rather than surfacing
    // a spurious conflict to the admin for what should be silent retry.
    const maxAttempts = 3;
    let doc: HydratedDocument<IDepartment> | undefined;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const code = await this.generateDepartmentCode(company, input.name);
      try {
        doc = await Department.create({
          company,
          branch: null,
          name: input.name,
          code,
          description: input.description ?? null,
          hod,
          createdBy: actorId,
        });
        break;
      } catch (error) {
        const isCodeConflict =
          isDuplicateKeyError(error) && Object.keys(error.keyPattern ?? {}).includes('code');
        if (isCodeConflict && attempt < maxAttempts) {
          continue;
        }
        throw this.translateWriteError(error);
      }
    }

    await this.audit(AuditAction.Create, doc!._id, actorId, []);

    const populated = (await doc!.populate(HOD_POPULATE)) as unknown as PopulatedDepartment;
    return toResponseDto(populated);
  }

  async update(
    actorId: string,
    id: string,
    input: UpdateDepartmentInput,
  ): Promise<DepartmentResponseDto> {
    const company = await this.resolveActorCompany(actorId);

    const doc = await Department.findOne({ _id: id, company, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Department not found');
    }

    const changes: IFieldChange[] = [];
    const applyChange = (field: string, oldValue: unknown, newValue: unknown): void => {
      if (String(oldValue) !== String(newValue)) {
        changes.push({ field, oldValue, newValue });
      }
    };

    if (input.name !== undefined) {
      applyChange('name', doc.name, input.name);
      doc.name = input.name;
    }
    if (input.description !== undefined) {
      applyChange('description', doc.description, input.description);
      doc.description = input.description;
    }
    if (input.status !== undefined) {
      applyChange('status', doc.status, input.status);
      doc.status = input.status;
    }
    if (input.hod !== undefined) {
      const newHod = await this.resolveHod(company, input.hod);
      applyChange('hod', doc.hod, newHod);
      doc.hod = newHod;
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

    const populated = (await doc.populate(HOD_POPULATE)) as unknown as PopulatedDepartment;
    return toResponseDto(populated);
  }

  async updateStatus(actorId: string, id: string, status: RecordStatus): Promise<DepartmentResponseDto> {
    return this.update(actorId, id, { status });
  }

  /** The JWT payload (`req.user`) has no `company` claim (see `types/express.d.ts`) — every service method resolves it fresh from the acting user's own record instead. */
  private async resolveActorCompany(actorId: string): Promise<Types.ObjectId> {
    const actor = await User.findById(actorId).select('company').lean().exec();
    if (!actor) {
      throw ApiError.unauthorized();
    }
    return actor.company;
  }

  private async resolveHod(
    company: Types.ObjectId,
    hodId: string | null | undefined,
  ): Promise<Types.ObjectId | null> {
    if (!hodId) {
      return null;
    }
    const exists = await User.exists({ _id: hodId, company, isDeleted: false });
    if (!exists) {
      throw ApiError.badRequest('Selected department head was not found');
    }
    return new Types.ObjectId(hodId);
  }

  /** `QA` -> `QA01` -> `QA02` ... when the mnemonic derived from `name` collides with a code already in use, or `DEPT0001` when the name yields no usable mnemonic at all. Scoped to `company`, matching `code`'s own `{company, code}` unique index. */
  private async generateDepartmentCode(company: Types.ObjectId, name: string): Promise<string> {
    const base = deriveDepartmentCodeBase(name);
    if (base) {
      const candidate = await this.firstAvailableDepartmentCode(company, base);
      if (candidate) {
        return candidate;
      }
    }
    return this.generateFallbackDepartmentCode(company);
  }

  /** Tries `base` itself, then `base01`, `base02`, ... — existing rows (including hand-seeded ones a name-derived mnemonic can collide with, e.g. a new "Human Resources" against a legacy "HR") are the source of truth here, not a blind counter. Returns `null` only if the whole suffix block is exhausted, which falls through to the `DEPT####` fallback rather than failing the request. */
  private async firstAvailableDepartmentCode(
    company: Types.ObjectId,
    base: string,
  ): Promise<string | null> {
    const bareTaken = await Department.exists({ company, code: base });
    if (!bareTaken) {
      return base;
    }
    for (let n = 1; n <= DEPARTMENT_CODE_MAX_SUFFIX; n += 1) {
      const candidate = `${base}${String(n).padStart(DEPARTMENT_CODE_SUFFIX_LENGTH, '0')}`;
      const taken = await Department.exists({ company, code: candidate });
      if (!taken) {
        return candidate;
      }
    }
    return null;
  }

  private async generateFallbackDepartmentCode(company: Types.ObjectId): Promise<string> {
    for (let attempt = 0; attempt < DEPARTMENT_CODE_MAX_SUFFIX; attempt += 1) {
      const seq = await Counter.getNextSequence(CounterKey.Department);
      const candidate = `${DEPARTMENT_CODE_FALLBACK_PREFIX}${String(seq).padStart(
        DEPARTMENT_CODE_FALLBACK_SEQUENCE_LENGTH,
        '0',
      )}`;
      const taken = await Department.exists({ company, code: candidate });
      if (!taken) {
        return candidate;
      }
    }
    throw ApiError.internal('Could not generate a unique department code');
  }

  /** Only duplicate-key violations are translated into a meaningful `ApiError` here — anything else is rethrown as-is so `errorMiddleware` reports it as the unexpected 500 it actually is, instead of masking a real bug as a 400. */
  private translateWriteError(error: unknown): unknown {
    if (isDuplicateKeyError(error)) {
      const field = Object.keys(error.keyPattern ?? {}).find((key) => key !== 'company');
      if (field === 'code') {
        return ApiError.conflict('A department with this code already exists');
      }
      if (field === 'name') {
        return ApiError.conflict('A department with this name already exists');
      }
      return ApiError.conflict('Department already exists');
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
      entityType: EntityType.Department,
      entityId,
      action,
      changes,
      performedBy: actorId,
      status: LogStatus.Success,
    });
  }
}
