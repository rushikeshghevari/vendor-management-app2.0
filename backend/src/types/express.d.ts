import type { Role } from '@shared/constants';

/**
 * Shape attached to `req.user` once `middlewares/auth.middleware.ts`
 * verifies a JWT. Kept minimal and decoupled from the `users` module's
 * Mongoose document — the request-scoped identity is not the persisted
 * user record.
 */
export interface AuthenticatedUser {
  id: string;
  role: Role;
  departmentId?: string;
  /** Permission codes (`module:action`) resolved from the user's role at token-issue time — see `modules/auth/auth.service.ts`. Drives `requirePermission`/`requireAnyPermission`/`requireAllPermissions`. */
  permissions: string[];
  /** See `AccessTokenPayload.mustChangePassword` (`modules/auth/auth.types.ts`) — same claim, decoded. `authMiddleware` itself enforces the resulting gate, so downstream code only ever sees this `true` on the small allowlist of routes still reachable while it is. */
  mustChangePassword: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
