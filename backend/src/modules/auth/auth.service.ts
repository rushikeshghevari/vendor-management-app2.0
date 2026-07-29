import crypto from 'node:crypto';
import type { SignOptions } from 'jsonwebtoken';
import { env } from '@config/env';
import { User } from '@modules/users';
import type { IUser } from '@modules/users';
import { NotificationsService } from '@modules/notifications';
import { AuditLog, AuditAction, LogStatus, RecordStatus } from '@shared/database';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { emailProvider } from '@shared/email';
import {
  hashPassword,
  comparePassword,
  signToken,
  verifyToken,
  hashToken,
  getTokenExpiry,
} from '@shared/security';
import type { IRole } from './role.model';
import type { IPermission } from './permission.model';
import {
  ACCOUNT_LOCK_DURATION_MS,
  GENERIC_LOGIN_FAILURE_MESSAGE,
  MAX_FAILED_LOGIN_ATTEMPTS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from './auth.constants';
import type { AccessTokenPayload, AuthTokens, RefreshTokenPayload, RequestMeta } from './auth.types';

/** `User.role` populated with its `Permission` documents — what every auth flow needs to compute the access token's `permissions` claim and audit `performedByRoleCode`. `IUser` already extends `Document` (see `users.model.ts`), so this stays a hydrated document without needing `HydratedDocument<T>` on top. */
type PopulatedRole = Omit<IRole, 'permissions'> & { permissions: IPermission[] };
type AuthUser = Omit<IUser, 'role'> & { role: PopulatedRole };

const ROLE_POPULATE = { path: 'role', populate: { path: 'permissions' } } as const;

/**
 * Auth module — business logic.
 *
 * Framework-agnostic: no `req`/`res` here, only called from
 * `auth.controller.ts`. Refresh-token sessions live embedded on
 * `User.sessions[]` (see `modules/users/users.model.ts`) rather than a
 * separate collection — every method below that issues or revokes a
 * session is reading/writing that array.
 */
export class AuthService {
  private readonly notificationsService = new NotificationsService();

  async login(email: string, password: string, meta: RequestMeta): Promise<{ user: AuthUser; tokens: AuthTokens }> {
    const user = (await User.findOne({ email: email.toLowerCase(), isDeleted: false })
      .select('+passwordHash')
      .populate(ROLE_POPULATE)
      .exec()) as AuthUser | null;

    if (!user || user.status !== RecordStatus.Active) {
      throw ApiError.unauthorized(GENERIC_LOGIN_FAILURE_MESSAGE);
    }

    const now = new Date();

    if (user.lockUntil && user.lockUntil > now) {
      await this.audit(AuditAction.LoginFailed, user, meta, LogStatus.Failure, 'Account is locked');
      throw ApiError.forbidden(
        'Account is locked due to too many failed login attempts. Try again later.',
      );
    }

    if (user.lockUntil && user.lockUntil <= now) {
      user.lockUntil = null;
      user.failedLoginAttempts = 0;
    }

    const passwordMatches = await comparePassword(password, user.passwordHash);

    if (!passwordMatches) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        user.lockUntil = new Date(now.getTime() + ACCOUNT_LOCK_DURATION_MS);
      }
      await user.save();
      await this.audit(AuditAction.LoginFailed, user, meta, LogStatus.Failure, 'Invalid password');
      throw ApiError.unauthorized(GENERIC_LOGIN_FAILURE_MESSAGE);
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = now;

    const tokens = this.issueTokenPair(user, meta);
    await user.save();

    await this.audit(AuditAction.Login, user, meta, LogStatus.Success);

    return { user, tokens };
  }

  async refresh(rawRefreshToken: string, meta: RequestMeta): Promise<AuthTokens> {
    let payload: RefreshTokenPayload;
    try {
      payload = verifyToken<RefreshTokenPayload>(rawRefreshToken, env.JWT_REFRESH_SECRET);
    } catch {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    const hash = hashToken(rawRefreshToken);

    const user = (await User.findOne({
      _id: payload.id,
      isDeleted: false,
      'sessions.refreshTokenHash': hash,
    })
      .select('+sessions.refreshTokenHash')
      .populate(ROLE_POPULATE)
      .exec()) as AuthUser | null;

    if (!user) {
      // The JWT signature/expiry checked out, but no session on this user
      // matches the hash — either it was already rotated out, or this is
      // a replayed/stolen token. Defensively revoke every session for
      // this user id so a stolen refresh token can't be used piecemeal.
      await User.updateOne({ _id: payload.id }, { $set: { sessions: [] } }).exec();
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    const sessionIndex = user.sessions.findIndex((session) => session.refreshTokenHash === hash);
    const session = user.sessions[sessionIndex];

    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      user.sessions = [];
      await user.save();
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    session.revokedAt = new Date();

    const tokens = this.issueTokenPair(user, meta);
    await user.save();

    return tokens;
  }

  async logout(userId: string, rawRefreshToken: string, meta: RequestMeta): Promise<void> {
    const hash = hashToken(rawRefreshToken);

    const result = await User.updateOne(
      { _id: userId, 'sessions.refreshTokenHash': hash },
      { $set: { 'sessions.$.revokedAt': new Date() } },
    ).exec();

    await AuditLog.create({
      action: AuditAction.Logout,
      performedBy: userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      status: result.modifiedCount > 0 ? LogStatus.Success : LogStatus.Failure,
      errorMessage: result.modifiedCount > 0 ? null : 'Refresh token not found or already revoked',
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    meta: RequestMeta,
  ): Promise<{ user: AuthUser; tokens: AuthTokens }> {
    const user = (await User.findById(userId)
      .select('+passwordHash')
      .populate(ROLE_POPULATE)
      .exec()) as AuthUser | null;
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    const matches = await comparePassword(currentPassword, user.passwordHash);
    if (!matches) {
      await AuditLog.create({
        action: AuditAction.PasswordChange,
        performedBy: user._id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        status: LogStatus.Failure,
        errorMessage: 'Current password is incorrect',
      });
      throw ApiError.badRequest('Current password is incorrect');
    }

    const now = new Date();
    user.passwordHash = await hashPassword(newPassword);
    user.passwordChangedAt = now;
    user.mustChangePassword = false;
    user.temporaryPasswordIssuedAt = null;
    // Revokes every other session, then immediately issues a fresh pair
    // for *this* one below — unlike a plain "log out everywhere", the
    // caller keeps working without a forced re-login. That matters most
    // for the mandatory first-login flow (see `authMiddleware`): its
    // access token carries `mustChangePassword: true`, so the client
    // needs an unflagged replacement in hand right here to continue
    // straight to the Dashboard.
    user.sessions = [];
    const tokens = this.issueTokenPair(user, meta);
    await user.save();

    await AuditLog.create({
      action: AuditAction.PasswordChange,
      performedBy: user._id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      status: LogStatus.Success,
    });

    // Best-effort — a notification failure must never fail the password
    // change itself, so this is isolated from the rest of the method.
    try {
      await this.notificationsService.notifyPasswordChanged(user._id.toString());
    } catch (error) {
      logger.error('Failed to send "password changed" notification', {
        userId: user._id.toString(),
        error,
      });
    }

    return { user, tokens };
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false }).exec();
    // Deliberately silent on a miss — a distinguishable response here would
    // let a caller enumerate which emails have accounts.
    if (!user) {
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetTokenHash = hashToken(rawToken);
    user.passwordResetExpires = new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);
    await user.save();

    if (emailProvider) {
      await emailProvider.send({
        to: user.email,
        subject: 'Reset your password',
        html: `<p>Use this token to reset your password: <strong>${rawToken}</strong></p><p>It expires in 1 hour.</p>`,
      });
    } else if (env.NODE_ENV !== 'production') {
      // No email provider is wired up yet (shared/email is a placeholder —
      // see shared/email/email.provider.ts). Logging the token keeps the
      // reset flow usable in development without one; never done in
      // production, where a silently-dropped email would need real
      // delivery, not a log line.
      logger.warn(`[dev only] Password reset token for ${user.email}: ${rawToken}`);
    }
  }

  async resetPassword(rawToken: string, newPassword: string, meta: RequestMeta): Promise<void> {
    const hash = hashToken(rawToken);

    const user = await User.findOne({
      passwordResetTokenHash: hash,
      passwordResetExpires: { $gt: new Date() },
    }).exec();

    if (!user) {
      throw ApiError.badRequest('Invalid or expired reset token');
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    // Same reasoning as changePassword — a successful reset invalidates
    // every existing session.
    user.sessions = [];
    await user.save();

    await AuditLog.create({
      action: AuditAction.PasswordChange,
      performedBy: user._id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      status: LogStatus.Success,
    });

    // Best-effort — a notification failure must never fail the password
    // reset itself, so this is isolated from the rest of the method.
    try {
      await this.notificationsService.notifyPasswordReset(user._id.toString());
    } catch (error) {
      logger.error('Failed to send "password reset" notification', {
        userId: user._id.toString(),
        error,
      });
    }
  }

  async me(userId: string): Promise<AuthUser> {
    const user = (await User.findById(userId)
      .populate(ROLE_POPULATE)
      .exec()) as AuthUser | null;

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return user;
  }

  /** Signs a new access/refresh token pair and pushes the refresh token's session onto `user.sessions` — caller is responsible for `user.save()`. */
  private issueTokenPair(user: AuthUser, meta: RequestMeta): AuthTokens {
    const permissions = user.role.permissions.map((permission) => permission.code);

    const accessPayload: AccessTokenPayload = {
      id: user._id.toString(),
      role: user.role.code,
      permissions,
      mustChangePassword: user.mustChangePassword,
      ...(user.department ? { departmentId: user.department.toString() } : {}),
    };

    // env.JWT_EXPIRES_IN/JWT_REFRESH_EXPIRES_IN are validated only as
    // non-empty strings by Zod (config/env.ts) — jsonwebtoken 9's types
    // narrow `expiresIn` to a template-literal union it can't verify from
    // a runtime string, and `exactOptionalPropertyTypes` rejects a cast
    // that leaves `| undefined` in the value type for an optional
    // property. `NonNullable` strips that, so this is the pragmatic
    // bridge between the two.
    type ExpiresIn = NonNullable<SignOptions['expiresIn']>;

    const accessToken = signToken(accessPayload, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN as unknown as ExpiresIn,
    });

    const refreshPayload: RefreshTokenPayload = { id: user._id.toString() };
    const refreshToken = signToken(refreshPayload, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN as unknown as ExpiresIn,
      jwtid: crypto.randomUUID(),
    });

    const expiresAt = getTokenExpiry(refreshToken);
    if (!expiresAt) {
      throw ApiError.internal('Failed to compute refresh token expiry');
    }

    user.sessions.push({
      refreshTokenHash: hashToken(refreshToken),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      issuedAt: new Date(),
      expiresAt,
      revokedAt: null,
    });

    return { accessToken, refreshToken };
  }

  private async audit(
    action: AuditAction,
    user: AuthUser,
    meta: RequestMeta,
    status: LogStatus,
    errorMessage: string | null = null,
  ): Promise<void> {
    await AuditLog.create({
      action,
      performedBy: user._id,
      performedByRoleCode: user.role.code,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      status,
      errorMessage,
    });
  }
}
