import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

/** Refresh-token session tracking, embedded rather than a separate top-level collection — supports multi-device login and per-session revocation. */
export interface ISession {
  refreshTokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  issuedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

const sessionSchema = new Schema<ISession>(
  {
    refreshTokenHash: { type: String, required: true, select: false },
    userAgent: { type: String, default: null },
    ipAddress: { type: String, default: null },
    issuedAt: { type: Date, required: true, default: () => new Date() },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { _id: false },
);

export interface IUser extends Document, IBaseDocument {
  company: Types.ObjectId;
  employeeId: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  /** Never queried by default (`select: false`) — populated by the auth service with an already-hashed value; hashing itself is a business-logic concern, not implemented here. */
  passwordHash: string;
  role: Types.ObjectId;
  /** Required *by application rule* when the resolved role code is HOD/DEPARTMENT_USER; null for SUPER_ADMIN/CEO/ACCOUNTS/PAYMENT. Directors are linked to departments via ApprovalMatrix, not here — one director can oversee more than one department. */
  department: Types.ObjectId | null;
  branch: Types.ObjectId | null;
  designation: string | null;
  /** Future-ready only — no upload endpoint exists yet, so this is always null today; see `modules/users/users.service.ts`. */
  photo: Types.ObjectId | null;
  isEmailVerified: boolean;
  lastLoginAt: Date | null;
  sessions: ISession[];
  /** Consecutive failed login attempts since the last success; reset to 0 on success or once `lockUntil` expires. */
  failedLoginAttempts: number;
  /** Set once `failedLoginAttempts` crosses the auth module's threshold; login is rejected while this is in the future. */
  lockUntil: Date | null;
  /** Hash of the current forgot-password token, if any; never the raw token. `select: false` like `passwordHash`. */
  passwordResetTokenHash: string | null;
  passwordResetExpires: Date | null;
  /** True right after `create()`/admin `resetPassword()` issue a system-generated temporary password — forces the mandatory "Set New Password" flow on next login before anything else is reachable (see `middlewares/auth.middleware.ts`). Cleared by `AuthService.changePassword`. */
  mustChangePassword: boolean;
  /** Set whenever `mustChangePassword` is cleared via a real password change — `null` for an account that has never completed one (e.g. still on its original temporary password). */
  passwordChangedAt: Date | null;
  /** When the current temporary password was generated; `null` once the user sets their own. Informational only (e.g. for a future "expire unused temp passwords after N days" policy) — not read anywhere yet. */
  temporaryPasswordIssuedAt: Date | null;
  status: RecordStatus;
}

const userSchema = new Schema<IUser>({
  ...baseSchemaFields,
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  employeeId: { type: String, trim: true, default: null },
  firstName: { type: String, required: true, trim: true, maxlength: 50 },
  lastName: { type: String, required: true, trim: true, maxlength: 50 },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    unique: true,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  phone: { type: String, trim: true, default: null, match: /^[0-9]{10}$/ },
  passwordHash: { type: String, required: true, select: false },
  role: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  designation: { type: String, trim: true, maxlength: 100, default: null },
  photo: { type: Schema.Types.ObjectId, ref: 'File', default: null },
  isEmailVerified: { type: Boolean, default: false },
  lastLoginAt: { type: Date, default: null },
  sessions: { type: [sessionSchema], default: [] },
  failedLoginAttempts: { type: Number, default: 0, min: 0 },
  lockUntil: { type: Date, default: null },
  passwordResetTokenHash: { type: String, default: null, select: false },
  passwordResetExpires: { type: Date, default: null },
  mustChangePassword: { type: Boolean, default: false },
  passwordChangedAt: { type: Date, default: null },
  temporaryPasswordIssuedAt: { type: Date, default: null },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(userSchema);

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const sanitized = ret as unknown as Record<string, unknown>;
    delete sanitized['passwordHash'];
    delete sanitized['sessions'];
    delete sanitized['passwordResetTokenHash'];
    return ret;
  },
});

userSchema.index({ employeeId: 1 }, { unique: true, sparse: true });
userSchema.index({ company: 1, department: 1, role: 1 });
userSchema.index({ 'sessions.refreshTokenHash': 1 }, { sparse: true });
userSchema.index({ status: 1, isDeleted: 1 });
userSchema.index({ passwordResetTokenHash: 1 }, { sparse: true });

export const User = getModel<IUser>('User', userSchema);
