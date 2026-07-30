import type { BadgeVariant } from '@components/index';
import type { PurchaseOrderStatus } from '../types/purchase-orders.types';

export const PURCHASE_ORDER_STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  SENT_TO_VENDOR: 'Sent to Vendor',
  VENDOR_ACCEPTED: 'Vendor Accepted',
  VENDOR_REJECTED: 'Vendor Rejected',
  CANCELLED: 'Cancelled',
};

export const PURCHASE_ORDER_STATUS_BADGE_VARIANT: Record<PurchaseOrderStatus, BadgeVariant> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  SENT_TO_VENDOR: 'primary',
  VENDOR_ACCEPTED: 'success',
  VENDOR_REJECTED: 'danger',
  CANCELLED: 'neutral',
};
