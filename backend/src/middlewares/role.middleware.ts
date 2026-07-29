import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '@shared/responses';
import type { Role } from '@shared/constants';

/**
 * Role-based access control guard. Must run after `authMiddleware` so
 * `req.user` is populated. Usage: `router.get('/', authMiddleware, requireRole(Role.Hod), handler)`.
 */
export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(ApiError.forbidden('You do not have permission to perform this action'));
      return;
    }

    next();
  };
}
