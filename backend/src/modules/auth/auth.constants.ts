/**
 * Auth module — constants.
 */

/**
 * Consecutive failed logins allowed before an account is locked. Mirrors
 * the seeded `security.maxLoginAttempts` setting (see
 * `database/seed/seedConstants.ts` → SETTINGS_SEED) as a fixed value —
 * the Settings module that would make this dynamically DB-editable is
 * out of scope for this phase.
 */
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;

/** How long an account stays locked once `MAX_FAILED_LOGIN_ATTEMPTS` is reached. */
export const ACCOUNT_LOCK_DURATION_MS = 15 * 60 * 1000;

/** How long a forgot-password token remains valid. */
export const PASSWORD_RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

/** Deliberately generic — never reveals whether the email or the password was wrong, to avoid account enumeration. */
export const GENERIC_LOGIN_FAILURE_MESSAGE = 'Invalid email or password';
