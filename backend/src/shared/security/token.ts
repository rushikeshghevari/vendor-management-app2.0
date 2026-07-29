import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';

/** Signs a JWT with the given payload, secret, and options (`expiresIn`, `jwtid`, ...). */
export function signToken<T extends object>(
  payload: T,
  secret: string,
  options: SignOptions,
): string {
  return jwt.sign(payload, secret, options);
}

/** Verifies and decodes a JWT, throwing if the signature is invalid or it has expired. */
export function verifyToken<T>(token: string, secret: string): T {
  return jwt.verify(token, secret) as T;
}

/**
 * Deterministic SHA-256 hash of a raw token, for storing/looking up
 * refresh/reset tokens without ever persisting the raw value (backs
 * `User.sessions[].refreshTokenHash` and `User.passwordResetTokenHash`).
 * Deterministic on purpose — unlike bcrypt, this lets a stored hash be
 * found by a direct equality query. That's safe here because refresh and
 * reset tokens are already high-entropy random values (32+ bytes from
 * `jsonwebtoken`/`crypto.randomBytes`), not low-entropy user-chosen
 * secrets like passwords, so there's no offline-guessing risk to a
 * fast, unsalted hash.
 */
export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/** Reads the `exp` claim off an already-signed JWT without verifying its signature — used right after `signToken` to compute a session's `expiresAt`. */
export function getTokenExpiry(token: string): Date | null {
  const decoded = jwt.decode(token);
  if (decoded && typeof decoded === 'object' && typeof decoded.exp === 'number') {
    return new Date(decoded.exp * 1000);
  }
  return null;
}
