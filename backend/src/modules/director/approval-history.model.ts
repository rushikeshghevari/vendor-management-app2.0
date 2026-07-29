import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import type { EntityType } from '@shared/database';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  LogStatus,
  polymorphicEntityFields,
  type IBaseDocument,
} from '@shared/database';

/** One approver's decision on one approvable entity (Requirement, Quotation, ...). Never overwritten — see the append-only note below. */
export enum ApprovalHistoryAction {
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  Escalated = 'ESCALATED',
  Delegated = 'DELEGATED',
  Pending = 'PENDING',
}

export interface IDeviceInfo {
  userAgent: string | null;
  platform: string | null;
  deviceType: string | null;
}

const deviceInfoSchema = new Schema<IDeviceInfo>(
  {
    userAgent: { type: String, default: null },
    platform: { type: String, default: null },
    deviceType: { type: String, default: null },
  },
  { _id: false },
);

export interface IApprovalHistory extends Document, IBaseDocument {
  entityType: EntityType;
  entityId: Types.ObjectId;
  approver: Types.ObjectId;
  role: Types.ObjectId | null;
  action: ApprovalHistoryAction;
  previousStatus: string | null;
  newStatus: string | null;
  approvedDate: Date | null;
  rejectedDate: Date | null;
  ipAddress: string | null;
  deviceInfo: IDeviceInfo;
  status: LogStatus;
}

const approvalHistorySchema = new Schema<IApprovalHistory>({
  ...baseSchemaFields,
  ...polymorphicEntityFields,
  approver: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: Schema.Types.ObjectId, ref: 'Role', default: null },
  action: { type: String, enum: Object.values(ApprovalHistoryAction), required: true },
  previousStatus: { type: String, default: null },
  newStatus: { type: String, default: null },
  approvedDate: { type: Date, default: null },
  rejectedDate: { type: Date, default: null },
  ipAddress: { type: String, default: null },
  deviceInfo: { type: deviceInfoSchema, default: () => ({}) },
  status: {
    type: String,
    enum: Object.values(LogStatus),
    default: LogStatus.Success,
    required: true,
  },
});

applyBaseSchema(approvalHistorySchema);

// Append-only by convention — see the identical note in
// shared/database/activity-log.model.ts. Base fields (isDeleted/deletedBy/
// updatedAt/version) exist for schema consistency; the service layer
// must never update or delete an entry.

approvalHistorySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
approvalHistorySchema.index({ approver: 1, createdAt: -1 });

export const ApprovalHistory = getModel<IApprovalHistory>('ApprovalHistory', approvalHistorySchema);
