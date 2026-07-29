import type { RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '@config/env';
import { ApiError } from '@shared/responses';

/**
 * Throttles brute-force-sensitive auth endpoints (login, forgot-password,
 * reset-password). Keyed by IP by default (express-rate-limit's
 * standard behavior), which is sufficient here since these routes are
 * unauthenticated — there's no user identity yet to key on.
 *
 * A no-op under `NODE_ENV=test`: express-rate-limit's in-memory store is
 * a single counter shared by every request the process makes, so it
 * would otherwise trip across unrelated test cases run back-to-back in
 * the same file rather than reflecting real abuse.
 */
export const authRateLimiter: RequestHandler =
  env.NODE_ENV === 'test'
    ? (_req, _res, next) => next()
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (_req, _res, next) => {
          next(new ApiError(429, 'Too many attempts. Please try again later.'));
        },
      });
