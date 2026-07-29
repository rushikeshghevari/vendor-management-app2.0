import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '@config/env';
import { ApiError } from '@shared/responses';
import type { AuthenticatedUser } from '@app-types/index';

/**
 * The only routes a `mustChangePassword: true` access token may call —
 * everything else (including the Dashboard's own data) is a 403 until the
 * mandatory "Set New Password" flow completes. `/me` stays reachable so
 * the mobile app can still bootstrap/restore this exact state after a
 * cold start; `/logout` stays reachable so a user can back out to the
 * login screen instead of being stuck. Matched against `req.originalUrl`
 * (not `req.path`), which stays the full absolute path no matter how deep
 * this middleware runs inside a mounted router — `req.path` would be
 * relative to whichever module's router happens to be using it.
 */
const PASSWORD_CHANGE_ALLOWED_PATHS = new Set([
  `${env.API_PREFIX}/auth/change-password`,
  `${env.API_PREFIX}/auth/logout`,
  `${env.API_PREFIX}/auth/me`,
]);

/**
 * Verifies the JWT access token on the `Authorization: Bearer <token>`
 * header and attaches the decoded identity to `req.user`.
 *
 * This is transport-layer plumbing only — it has no knowledge of how a
 * token was issued or refreshed. Token issuance, rotation, and the
 * login/refresh business logic itself belong to `modules/auth` and are
 * not implemented in this scaffold.
 */
export function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    next(ApiError.unauthorized('Missing or malformed Authorization header'));
    return;
  }

  const token = header.slice('Bearer '.length);

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthenticatedUser;

    if (payload.mustChangePassword === true) {
      const path = req.originalUrl.split('?')[0];
      if (!path || !PASSWORD_CHANGE_ALLOWED_PATHS.has(path)) {
        next(ApiError.forbidden('You must set a new password before continuing', [
          'PASSWORD_CHANGE_REQUIRED',
        ]));
        return;
      }
    }

    req.user = payload;
    next();
  } catch {
    next(ApiError.unauthorized('Invalid or expired access token'));
  }
}

/** Alias matching the auth module's `requireAuth()` naming — same middleware, same behavior. */
export const requireAuth = authMiddleware;
