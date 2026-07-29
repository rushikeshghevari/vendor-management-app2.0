import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '@shared/responses';

/**
 * Permission-based access control guards, driven entirely by the
 * `permissions` claim `authMiddleware`/`requireAuth` decodes onto
 * `req.user` — itself resolved from the database-seeded `Role` →
 * `Permission` graph at token-issue time (see
 * `modules/auth/auth.service.ts`), never hardcoded here. Must run after
 * `requireAuth` so `req.user` is populated.
 */

/** User must have every one of the given permission codes. */
export function requireAllPermissions(...codes: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(ApiError.unauthorized());
      return;
    }

    const hasAll = codes.every((code) => user.permissions.includes(code));
    if (!hasAll) {
      next(ApiError.forbidden('You do not have permission to perform this action'));
      return;
    }

    next();
  };
}

/** User must have at least one of the given permission codes. */
export function requireAnyPermission(...codes: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(ApiError.unauthorized());
      return;
    }

    const hasAny = codes.some((code) => user.permissions.includes(code));
    if (!hasAny) {
      next(ApiError.forbidden('You do not have permission to perform this action'));
      return;
    }

    next();
  };
}

/** Single-permission convenience wrapper. Usage: `router.post('/', requireAuth, requirePermission('quotations:approve'), handler)`. */
export function requirePermission(code: string) {
  return requireAllPermissions(code);
}
