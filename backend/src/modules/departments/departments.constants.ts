/**
 * Departments module — constants.
 */

/** `Department.code` shape after the schema's own `uppercase: true` transform — letters, digits, `_`/`-`, 2–20 chars. Used by `DepartmentsService.deriveDepartmentCodeBase` to sanity-check a generated abbreviation before trying it. */
export const DEPARTMENT_CODE_REGEX = /^[A-Z0-9_-]{2,20}$/;

/** Common connector words stripped before deriving a code from a department name (`"Research & Development"` -> `["Research", "Development"]` -> `"RD"`, not `"R&D"`-ish noise). */
export const DEPARTMENT_CODE_STOPWORDS = new Set(['and', 'the', 'of', 'for', '&']);

/** Fallback prefix when a name yields no usable abbreviation (see `generateDepartmentCode`) — `DEPT0001`, `DEPT0002`, ... */
export const DEPARTMENT_CODE_FALLBACK_PREFIX = 'DEPT';
export const DEPARTMENT_CODE_FALLBACK_SEQUENCE_LENGTH = 4;

/** Numeric-suffix width when a base abbreviation collides with an existing code — `QA` -> `QA01`, `QA02`, ... Also bounds how many candidates `firstAvailableDepartmentCode` will probe before giving up. */
export const DEPARTMENT_CODE_SUFFIX_LENGTH = 2;
export const DEPARTMENT_CODE_MAX_SUFFIX = 99;

/** Fields the list endpoint may sort by — whitelisted so `sortBy` can never reach `.sort()` unvalidated. */
export const DEPARTMENT_SORTABLE_FIELDS = ['name', 'code', 'createdAt', 'updatedAt'] as const;

export type DepartmentSortableField = (typeof DEPARTMENT_SORTABLE_FIELDS)[number];

export const DEFAULT_DEPARTMENT_SORT_FIELD: DepartmentSortableField = 'name';
