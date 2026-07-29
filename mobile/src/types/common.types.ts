import type { Role } from '@constants/index';

/**
 * Normalized app-side user shape, built from the backend's populated
 * `GET /auth/me` / `POST /auth/login` response (a full User document with
 * `role` populated to `{ code, name, permissions }`) — see
 * `modules/auth/types/auth.types.ts` → `normalizeAuthUser`. `role` stays a
 * flat `Role` code (not the raw populated object) so `ProtectedRoute` and
 * `RootNavigator` can keep comparing against it directly.
 */
export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  roleName: string;
  permissions: string[];
  departmentId: string | null;
  /** True right after an admin creates the account or resets its password — `RootNavigator` renders the mandatory `SetNewPasswordScreen` instead of the Dashboard while this is true, mirroring the backend's own access-token-level gate (see `modules/auth/services/auth.api.ts`'s `changePassword`). */
  mustChangePassword: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}
