import type { BadgeVariant } from '@components/index';
import type { InvoiceStatus } from '../types/invoices.types';

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
  PAID: 'Paid',
};

export const INVOICE_STATUS_BADGE_VARIANT: Record<InvoiceStatus, BadgeVariant> = {
  DRAFT: 'neutral',
  SUBMITTED: 'warning',
  VERIFIED: 'success',
  REJECTED: 'danger',
  PAID: 'primary',
};
