/**
 * Shape attached to `req.vendor` once
 * `middlewares/vendor-auth.middleware.ts` verifies a Vendor Portal JWT.
 * Kept separate from `AuthenticatedUser`/`req.user` (`express.d.ts`) —
 * a vendor is a distinct principal type, never a `User`.
 */
export interface AuthenticatedVendor {
  id: string;
  companyName: string;
}

declare global {
  namespace Express {
    interface Request {
      vendor?: AuthenticatedVendor;
    }
  }
}

export {};
