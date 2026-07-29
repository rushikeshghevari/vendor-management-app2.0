import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  EntityType,
  getModel,
  LogStatus,
  type IBaseDocument,
} from './base.schema';

/** Compliance/forensic actions — see ActivityLog for the human-readable timeline instead. */
export enum AuditAction {
  Create = 'CREATE',
  Update = 'UPDATE',
  Delete = 'DELETE',
  SoftDelete = 'SOFT_DELETE',
  Restore = 'RESTORE',
  Approve = 'APPROVE',
  Reject = 'REJECT',
  Login = 'LOGIN',
  Logout = 'LOGOUT',
  LoginFailed = 'LOGIN_FAILED',
  PermissionChange = 'PERMISSION_CHANGE',
  StatusChange = 'STATUS_CHANGE',
  Export = 'EXPORT',
  PasswordChange = 'PASSWORD_CHANGE',
}

export interface IFieldChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface IAuditLog extends Document, IBaseDocument {
  entityType: EntityType | null;
  entityId: Types.ObjectId | null;
  action: AuditAction;
  changes: IFieldChange[];
  performedBy: Types.ObjectId | null;
  /** Denormalized `Role.code` at the time of the action — a user's role can change later; this must reflect what it was *then*. */
  performedByRoleCode: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  status: LogStatus;
  errorMessage: string | null;
}

const fieldChangeSchema = new Schema<IFieldChange>(
  {
    field: { type: String, required: true },
    oldValue: { type: Schema.Types.Mixed },
    newValue: { type: Schema.Types.Mixed },
  },
  { _id: false },
);

const auditLogSchema = new Schema<IAuditLog>({
  ...baseSchemaFields,
  entityType: { type: String, enum: Object.values(EntityType), default: null },
  entityId: { type: Schema.Types.ObjectId, refPath: 'entityType', default: null },
  action: { type: String, enum: Object.values(AuditAction), required: true },
  changes: { type: [fieldChangeSchema], default: [] },
  performedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  performedByRoleCode: { type: String, default: null },
  ipAddress: { type: String, default: null },
  userAgent: { type: String, default: null },
  status: {
    type: String,
    enum: Object.values(LogStatus),
    default: LogStatus.Success,
    required: true,
  },
  errorMessage: { type: String, default: null },
});

applyBaseSchema(auditLogSchema);

auditLogSchema.pre('validate', function checkErrorMessage() {
  if (this.status === LogStatus.Failure && !this.errorMessage) {
    this.invalidate('errorMessage', 'errorMessage is required when status is FAILURE');
  }
});

// Append-only by convention — see the identical note in activity-log.model.ts.
// Base fields (isDeleted/deletedBy/updatedAt/version) exist for schema
// consistency; the service layer must never update or delete an entry.

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ performedBy: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

export const AuditLog = getModel<IAuditLog>('AuditLog', auditLogSchema);
