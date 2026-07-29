import type { Role as RoleCode } from '@shared/constants';

/**
 * Auth module — domain types.
 */

/** Claims signed into the access token — mirrors `AuthenticatedUser` (types/express.d.ts), which is what `authMiddleware` decodes it back into. */
export interface AccessTokenPayload {
  id: string;
  role: RoleCode;
  departmentId?: string;
  permissions: string[];
  /** Mirrors `User.mustChangePassword` as of token issuance — lets `authMiddleware` block everything except the password-change allowlist without a DB round trip on every request. Always set explicitly by `issueTokenPair`; re-issuing a token (login/refresh/changePassword) always reads the live DB value, so this can never go stale mid-token-lifetime the way a cached permission list could. */
  mustChangePassword: boolean;
}

/** Claims signed into the refresh token. Deliberately minimal — the raw token itself is never trusted for anything beyond identifying which user/session to look up; validity is decided by the matching `User.sessions[]` entry, not the JWT payload alone. */
export interface RefreshTokenPayload {
  id: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}
