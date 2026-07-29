import { useAppSelector } from '@store/hooks';

export interface DepartmentPermissions {
  canCreate: boolean;
  canEdit: boolean;
}

/**
 * Departments module — hooks.
 *
 * Client-side mirror of the backend's `departments:create`/
 * `departments:update` gate (Super Admin + CEO only — see
 * `backend/.../seedConstants.ts` → `ROLE_PERMISSION_MAP`). This only hides
 * UI a user couldn't act on anyway; the backend enforces the real
 * boundary via `requirePermission` on each route, so this staying in
 * sync is a UX nicety, not the security boundary itself.
 */
export function useDepartmentPermissions(): DepartmentPermissions {
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  return {
    canCreate: permissions.includes('departments:create'),
    canEdit: permissions.includes('departments:update'),
  };
}
