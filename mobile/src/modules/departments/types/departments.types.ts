/**
 * Departments module — domain types.
 *
 * The backend already responds with this app's normalized shape (`id`,
 * not a raw Mongoose `_id` — see `backend/.../departments.service.ts`'s
 * `toResponseDto`), so unlike `modules/auth/types/auth.types.ts` there's
 * no `Raw*` / `normalize*` bridging step needed here — the wire type and
 * the domain type are the same thing.
 */

export type DepartmentStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

export interface DepartmentHead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string | null;
  hod: DepartmentHead | null;
  status: DepartmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: DepartmentStatus;
}

/** `code` is intentionally excluded — backend-generated from `name` (e.g. `"Human Resources"` -> `"HR"`), never supplied by the client. See `Department.code`, shown read-only once the department exists. */
export interface CreateDepartmentRequest {
  name: string;
  description?: string | null;
}

export interface UpdateDepartmentRequest {
  name?: string;
  description?: string | null;
  status?: DepartmentStatus;
}

export interface UpdateDepartmentStatusRequest {
  status: DepartmentStatus;
}
