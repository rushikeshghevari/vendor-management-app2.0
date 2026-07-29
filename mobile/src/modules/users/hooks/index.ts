import { useAppSelector } from '@store/hooks';

export interface UserPermissions {
  canCreate: boolean;
  canEdit: boolean;
}

/**
 * Users module — hooks.
 *
 * Client-side mirror of the backend's `users:create`/`users:update` gate
 * (Super Admin + CEO only — see `backend/.../seedConstants.ts` →
 * `ROLE_PERMISSION_MAP`). `canEdit` also covers Reset Password/Activate/
 * Deactivate — all four are `users:update` on the backend. This only
 * hides UI a user couldn't act on anyway; the backend's own
 * `requirePermission` on each route is the real boundary.
 */
export function useUserPermissions(): UserPermissions {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  return {
    canCreate: permissions.includes('users:create'),
    canEdit: permissions.includes('users:update'),
  };
}
