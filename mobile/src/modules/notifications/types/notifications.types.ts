/**
 * Notifications module — domain types.
 *
 * Mirrors the backend's response shapes exactly (see
 * `backend/src/modules/notifications/notifications.dto.ts`,
 * `notifications.model.ts`, `device.model.ts`) — the backend already
 * responds in this app's normalized shape (`id`, not a raw Mongoose
 * `_id`), so there's no `Raw*`/`normalize*` bridging step needed here,
 * same as `modules/departments/types/departments.types.ts`.
 */

export type NotificationType =
  | 'REQUIREMENT_SUBMITTED'
  | 'REQUIREMENT_APPROVAL_PENDING'
  | 'REQUIREMENT_APPROVED'
  | 'REQUIREMENT_REJECTED'
  | 'VENDOR_INVITED'
  | 'QUOTATION_RECEIVED'
  | 'QUOTATION_APPROVAL_PENDING'
  | 'QUOTATION_APPROVED'
  | 'QUOTATION_REJECTED'
  | 'PO_ISSUED'
  | 'GRN_RECORDED'
  | 'INVOICE_SUBMITTED'
  | 'INVOICE_VERIFIED'
  | 'INVOICE_REJECTED'
  | 'PAYMENT_PROCESSED'
  | 'PAYMENT_COMPLETED'
  | 'SYSTEM_ANNOUNCEMENT'
  | 'USER_CREATED'
  | 'REQUIREMENT_CREATED'
  | 'REQUIREMENT_RETURNED'
  | 'QUOTATION_SUBMITTED'
  | 'DIRECTOR_APPROVAL_REQUIRED'
  | 'PURCHASE_ORDER_CREATED'
  | 'VENDOR_APPROVED'
  | 'INVOICE_UPLOADED'
  | 'PASSWORD_RESET'
  | 'PASSWORD_CHANGED';

/** Mirrors `backend/src/shared/database/base.schema.ts`'s `EntityType` — the polymorphic target a notification's `entityId` points into. */
export type EntityType =
  | 'User'
  | 'Company'
  | 'Branch'
  | 'Department'
  | 'Role'
  | 'Permission'
  | 'ApprovalMatrix'
  | 'Vendor'
  | 'VendorSubmission'
  | 'VendorDocument'
  | 'Requirement'
  | 'RequirementItem'
  | 'Quotation'
  | 'QuotationItem'
  | 'QuotationComparison'
  | 'PurchaseOrder'
  | 'PurchaseOrderItem'
  | 'Grn'
  | 'Invoice'
  | 'Payment'
  | 'Notification'
  | 'UserDevice'
  | 'Setting'
  | 'File'
  | 'ApprovalHistory';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  entityType: EntityType | null;
  entityId: string | null;
  user: string;
  priority?: string;
  metadata?: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
  sentAt: string | null;
}

export interface NotificationListParams {
  page?: number;
  limit?: number;
  isRead?: boolean;
  type?: NotificationType;
}

export interface NotificationListResult {
  items: AppNotification[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  /** Total unread count across the whole list, not just the current page — lets `NotificationBell` read a badge number off a cheap `limit: 1` call. */
  unreadCount: number;
}

export type DevicePlatform = 'ANDROID' | 'IOS' | 'WEB';

export interface RegisteredDevice {
  id: string;
  platform: DevicePlatform;
  deviceId: string;
  appVersion: string | null;
  lastActive: string;
  isActive: boolean;
}

export interface RegisterDeviceRequest {
  fcmToken: string;
  platform: DevicePlatform;
  deviceId: string;
  appVersion?: string | null;
}
