import type { BadgeVariant } from '@components/index';
import type { QuotationStatus } from '../types/quotations.types';

export const QUOTATION_STATUS_LABEL: Record<QuotationStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted to Director',
  UNDER_REVIEW: 'Under review',
  SHORTLISTED: 'Shortlisted',
  NOT_SELECTED: 'Not Selected',
  SELECTED: 'Selected by Director',
  PENDING_DIRECTOR_APPROVAL: 'Pending director approval',
  PENDING_CEO_APPROVAL: 'Pending CEO approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
  CONVERTED_TO_PO: 'Converted to PO',
  CANCELLED: 'Cancelled',
  FINALIZED: 'Finalized',
};

export const QUOTATION_STATUS_BADGE_VARIANT: Record<QuotationStatus, BadgeVariant> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'warning',
  SHORTLISTED: 'primary',
  NOT_SELECTED: 'neutral',
  SELECTED: 'primary',
  PENDING_DIRECTOR_APPROVAL: 'warning',
  PENDING_CEO_APPROVAL: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  EXPIRED: 'neutral',
  CONVERTED_TO_PO: 'success',
  CANCELLED: 'neutral',
  FINALIZED: 'primary',
};
