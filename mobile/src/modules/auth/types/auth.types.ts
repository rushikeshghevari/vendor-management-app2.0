import type { Role } from '@constants/index';
import type { AuthenticatedUser } from '@app-types/index';

/**
 * Auth module — domain types.
 *
 * `Raw*` types describe the backend's wire shape exactly (a populated
 * Mongoose `User` document) — independent from `AuthenticatedUser`, the
 * app's normalized Redux shape. `normalizeAuthUser` is the one place that
 * bridges the two.
 */

export interface RawAuthRole {
  code: Role;
  name: string;
  permissions: { code: string }[];
}

export interface RawAuthUser {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: RawAuthRole;
  department: string | null;
  mustChangePassword: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponseData {
  user: RawAuthUser;
  accessToken: string;
  refreshToken: string;
}

export interface RefreshResponseData {
  accessToken: string;
  refreshToken: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

/** Same shape as a login response — `POST /auth/change-password` now returns a fresh, unflagged token pair alongside the updated user so the mandatory first-login flow can continue straight to the Dashboard without a forced re-login (see `AuthService.changePassword` on the backend). */
export type ChangePasswordResponseData = LoginResponseData;

/** Bridges the backend's populated User document into this app's flat Redux user shape. */
export function normalizeAuthUser(raw: RawAuthUser): AuthenticatedUser {
  return {
    id: raw._id,
    firstName: raw.firstName,
    lastName: raw.lastName,
    email: raw.email,
    role: raw.role.code,
    roleName: raw.role.name,
    permissions: raw.role.permissions.map((permission) => permission.code),
    departmentId: raw.department,
    mustChangePassword: raw.mustChangePassword,
  };
}
