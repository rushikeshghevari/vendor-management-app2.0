import type { ReactNode } from 'react';
import { useAppSelector } from '@store/hooks';
import type { Role } from '@constants/index';

interface ProtectedRouteProps {
  allowedRoles?: Role[];
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Role-aware guard for gating parts of the authenticated tree, mirroring
 * the backend's `requireRole` middleware. Renders `fallback` (or nothing)
 * if the current user's role isn't in `allowedRoles`. Omit `allowedRoles`
 * to only require authentication.
 */
export function ProtectedRoute({ allowedRoles, fallback = null, children }: ProtectedRouteProps) {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);

  if (!isAuthenticated || !user) {
    return <>{fallback}</>;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
