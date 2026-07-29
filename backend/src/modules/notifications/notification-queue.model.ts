import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';
import { NotificationChannel, NotificationPriority } from './notifications.model';

export enum NotificationQueueStatus {
  Queued = 'QUEUED',
  Processing = 'PROCESSING',
  Sent = 'SENT',
  Failed = 'FAILED',
  Retrying = 'RETRYING',
  Cancelled = 'CANCELLED',
}

/**
 * Outbound delivery queue for a single channel send — distinct from
 * `Notification`, which is the in-app record a user sees. A vendor-facing
 * email (vendor has no `User` account) is queued here with
 * `recipientEmail` set and `notification`/`recipientUser` left `null`.
 */
export interface INotificationQueue extends Document, IBaseDocument {
  notification: Types.ObjectId | null;
  recipientUser: Types.ObjectId | null;
  recipientEmail: string | null;
  recipientPhone: string | null;
  channel: NotificationChannel;
  payload: Record<string, unknown>;
  status: NotificationQueueStatus;
  attempts: number;
  maxAttempts: number;
  lastAttemptAt: Date | null;
  nextRetryAt: Date | null;
  sentAt: Date | null;
  failureReason: string | null;
  providerResponse: Record<string, unknown> | null;
  priority: NotificationPriority;
}

const notificationQueueSchema = new Schema<INotificationQueue>({
  ...baseSchemaFields,
  notification: { type: Schema.Types.ObjectId, ref: 'Notification', default: null },
  recipientUser: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  recipientEmail: { type: String, trim: true, lowercase: true, default: null },
  recipientPhone: { type: String, trim: true, default: null },
  channel: { type: String, enum: Object.values(NotificationChannel), required: true },
  payload: { type: Schema.Types.Mixed, default: {} },
  status: {
    type: String,
    enum: Object.values(NotificationQueueStatus),
    default: NotificationQueueStatus.Queued,
    required: true,
  },
  attempts: { type: Number, default: 0, min: 0 },
  maxAttempts: { type: Number, default: 3, min: 1 },
  lastAttemptAt: { type: Date, default: null },
  nextRetryAt: { type: Date, default: null },
  sentAt: { type: Date, default: null },
  failureReason: { type: String, default: null },
  providerResponse: { type: Schema.Types.Mixed, default: null },
  priority: {
    type: String,
    enum: Object.values(NotificationPriority),
    default: NotificationPriority.Normal,
  },
});

applyBaseSchema(notificationQueueSchema);

notificationQueueSchema.index({ status: 1, nextRetryAt: 1 });
notificationQueueSchema.index({ recipientUser: 1, createdAt: -1 });
notificationQueueSchema.index({ notification: 1 });

export const NotificationQueue = getModel<INotificationQueue>(
  'NotificationQueue',
  notificationQueueSchema,
);
