import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import type { EntityType } from './base.schema';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  LogStatus,
  polymorphicEntityFields,
  type IBaseDocument,
} from './base.schema';

/** Human-readable timeline events — see AuditLog for the field-level forensic trail instead. */
export enum ActivityAction {
  Created = 'CREATED',
  Updated = 'UPDATED',
  Submitted = 'SUBMITTED',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  StatusChanged = 'STATUS_CHANGED',
  CommentAdded = 'COMMENT_ADDED',
  DocumentUploaded = 'DOCUMENT_UPLOADED',
  Assigned = 'ASSIGNED',
  Cancelled = 'CANCELLED',
  Completed = 'COMPLETED',
}

export interface IActivityLog extends Document, IBaseDocument {
  entityType: EntityType;
  entityId: Types.ObjectId;
  action: ActivityAction;
  /** Pre-rendered human-readable text, e.g. "Rahul Sharma approved Quotation QTN-2026-000045" — rendered at write time so entries never break if a name changes later. */
  description: string;
  performedBy: Types.ObjectId | null;
  metadata: Record<string, unknown>;
  status: LogStatus;
}

const activityLogSchema = new Schema<IActivityLog>({
  ...baseSchemaFields,
  ...polymorphicEntityFields,
  action: { type: String, enum: Object.values(ActivityAction), required: true },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  performedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  metadata: { type: Schema.Types.Mixed, default: {} },
  status: {
    type: String,
    enum: Object.values(LogStatus),
    default: LogStatus.Success,
    required: true,
  },
});

applyBaseSchema(activityLogSchema);

// Base fields (isDeleted/deletedBy/updatedAt/version) exist for schema
// consistency across the system, but this collection is append-only by
// convention: the service layer must never update or delete an entry,
// and the database role the API connects with should be granted
// insert+find only (no update/delete) on `activity_logs` in production.

activityLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
activityLogSchema.index({ performedBy: 1, createdAt: -1 });

export const ActivityLog = getModel<IActivityLog>('ActivityLog', activityLogSchema);
