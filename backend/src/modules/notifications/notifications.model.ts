import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  EntityType,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

export enum NotificationType {
  RequirementSubmitted = 'REQUIREMENT_SUBMITTED',
  RequirementApprovalPending = 'REQUIREMENT_APPROVAL_PENDING',
  RequirementApproved = 'REQUIREMENT_APPROVED',
  RequirementRejected = 'REQUIREMENT_REJECTED',
  VendorInvited = 'VENDOR_INVITED',
  QuotationReceived = 'QUOTATION_RECEIVED',
  QuotationApprovalPending = 'QUOTATION_APPROVAL_PENDING',
  QuotationApproved = 'QUOTATION_APPROVED',
  QuotationRejected = 'QUOTATION_REJECTED',
  QuotationFinalized = 'QUOTATION_FINALIZED',
  PoIssued = 'PO_ISSUED',
  GrnRecorded = 'GRN_RECORDED',
  GrnVerified = 'GRN_VERIFIED',
  GrnRejected = 'GRN_REJECTED',
  InvoiceSubmitted = 'INVOICE_SUBMITTED',
  InvoiceVerified = 'INVOICE_VERIFIED',
  InvoiceRejected = 'INVOICE_REJECTED',
  PaymentProcessed = 'PAYMENT_PROCESSED',
  PaymentCompleted = 'PAYMENT_COMPLETED',
  SystemAnnouncement = 'SYSTEM_ANNOUNCEMENT',
  // ---- Added for the FCM workflow-event catalog (NotificationService's
  // NOTIFICATION_TEMPLATES) — kept distinct from the similarly-named
  // members above rather than reusing them, since e.g. "created" and
  // "submitted" are genuinely different moments in a requirement's
  // lifecycle (draft creation vs. sending for HOD approval), not synonyms.
  UserCreated = 'USER_CREATED',
  RequirementCreated = 'REQUIREMENT_CREATED',
  RequirementReturned = 'REQUIREMENT_RETURNED',
  QuotationSubmitted = 'QUOTATION_SUBMITTED',
  DirectorApprovalRequired = 'DIRECTOR_APPROVAL_REQUIRED',
  PurchaseOrderCreated = 'PURCHASE_ORDER_CREATED',
  PurchaseOrderSent = 'PURCHASE_ORDER_SENT',
  VendorApproved = 'VENDOR_APPROVED',
  InvoiceUploaded = 'INVOICE_UPLOADED',
  PasswordReset = 'PASSWORD_RESET',
  PasswordChanged = 'PASSWORD_CHANGED',
  // ---- Added for the AI-Assisted Quotation Upload module. `QuotationReceived`
  // (already above) covers "Quotation Uploaded"; these two cover the two
  // AI-extraction-specific moments the feature brief calls out that have
  // no existing equivalent — a normal AI-extraction pass finishing
  // (mostly high-confidence, nothing urgent for a human) vs. one that
  // finished but landed under the review-confidence threshold (needs a
  // human before it can be saved), see quotations/quotations.service.ts's
  // notifyUploadOutcome.
  QuotationParsed = 'QUOTATION_PARSED',
  QuotationReviewRequired = 'QUOTATION_REVIEW_REQUIRED',
  VendorSubmitted = 'VENDOR_SUBMITTED',
  VendorPendingVerification = 'VENDOR_PENDING_VERIFICATION',
}

export enum NotificationChannel {
  InApp = 'IN_APP',
  Email = 'EMAIL',
  Whatsapp = 'WHATSAPP',
  Push = 'PUSH',
  Sms = 'SMS',
}

export enum NotificationPriority {
  Low = 'LOW',
  Normal = 'NORMAL',
  High = 'HIGH',
  Urgent = 'URGENT',
}

/**
 * In-app notification feed entry. `status` (ACTIVE/ARCHIVED, from the
 * shared `RecordStatus`) represents user-dismissal — deliberately not a
 * second, differently-named boolean, since that would just be the same
 * concept twice.
 */
export interface INotification extends Document, IBaseDocument {
  recipient: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  entityType: EntityType | null;
  entityId: Types.ObjectId | null;
  channels: NotificationChannel[];
  deliveryStatus: Record<string, unknown>;
  priority: NotificationPriority;
  metadata?: Record<string, unknown> | null;
  isRead: boolean;
  readAt: Date | null;
  /** When delivery was actually attempted (push sent, or logged as skipped in an unconfigured environment) — `null` until `NotificationService.notify` processes this record. Distinct from `createdAt`: the record always exists first, delivery happens right after in the same call today, but this stays a separate field for when that split becomes async (see `NotificationQueue`, which already tracks attempts/retries per channel). */
  sentAt: Date | null;
  status: RecordStatus;
}

const notificationSchema = new Schema<INotification>({
  ...baseSchemaFields,
  recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: Object.values(NotificationType), required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  message: { type: String, required: true, trim: true, maxlength: 1000 },
  entityType: { type: String, enum: Object.values(EntityType), default: null },
  entityId: { type: Schema.Types.ObjectId, refPath: 'entityType', default: null },
  channels: {
    type: [String],
    enum: Object.values(NotificationChannel),
    default: [NotificationChannel.InApp],
  },
  deliveryStatus: { type: Schema.Types.Mixed, default: {} },
  priority: {
    type: String,
    enum: Object.values(NotificationPriority),
    default: NotificationPriority.Normal,
  },
  metadata: { type: Schema.Types.Mixed, default: {} },
  isRead: { type: Boolean, default: false },
  readAt: { type: Date, default: null },
  sentAt: { type: Date, default: null },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(notificationSchema);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ entityType: 1, entityId: 1 });

export const Notification = getModel<INotification>('Notification', notificationSchema);
