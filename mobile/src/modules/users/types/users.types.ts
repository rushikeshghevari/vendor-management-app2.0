/**
 * Users module — domain types.
 *
 * The backend already responds with this app's normalized shape (`id`,
 * not a raw Mongoose `_id`) — same reasoning as
 * `modules/departments/types/departments.types.ts`, no `Raw*`/`normalize*`
 * bridging step needed here.
 */

export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

export interface UserRoleRef {
  id: string;
  name: string;
  code: string;
}

export interface UserDepartmentRef {
  id: string;
  name: string;
  code: string;
}

export interface UserCompanyRef {
  id: string;
  name: string;
}

export interface UserBranchRef {
  id: string;
  name: string;
}

/**
 * A user managed through this module — named `ManagedUser` (not `User`)
 * to stay unambiguous next to `state.auth.user`, the signed-in session's
 * own user object, which every screen in this app already calls `user`.
 */
export interface ManagedUser {
  id: string;
  employeeId: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  company: UserCompanyRef;
  branch: UserBranchRef | null;
  department: UserDepartmentRef | null;
  role: UserRoleRef;
  designation: string | null;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RoleOption {
  id: string;
  name: string;
  code: string;
}

export interface UserListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: UserStatus;
  department?: string;
  role?: string;
}

/** `employeeId` is intentionally excluded — backend-generated (`EMP0001`, `EMP0002`, ...), never supplied by the client. See `ManagedUser.employeeId`, shown read-only once the user exists. */
export interface CreateUserRequest {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  department?: string | null;
  role: string;
  designation?: string | null;
}

export interface CreateUserResult {
  user: ManagedUser;
  /** Shown once — there's no email delivery wired up yet, so this is the only way the admin learns the new user's password. */
  temporaryPassword: string;
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  department?: string | null;
  role?: string;
  designation?: string | null;
  status?: UserStatus;
}

export interface UpdateUserStatusRequest {
  status: UserStatus;
}

export interface ResetPasswordResult {
  temporaryPassword: string;
}
