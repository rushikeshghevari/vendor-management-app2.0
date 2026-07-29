import type { BadgeVariant } from '@components/index';
import type { RequirementStatus } from '../types/requirements.types';

export const REQUIREMENT_STATUS_LABEL: Record<RequirementStatus, string> = {
  DRAFT: 'Draft',
  PENDING_HOD_APPROVAL: 'Pending HOD Approval',
  HOD_REJECTED: 'Returned',
  APPROVED: 'Approved',
  QUOTATION_COLLECTION: 'Collecting Quotations',
  QUOTATION_COMPARISON: 'Comparing Quotations',
  QUOTATION_SELECTED: 'Quotation Selected',
  PO_ISSUED: 'PO Issued',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  CLOSED: 'Closed',
};

export const REQUIREMENT_STATUS_BADGE_VARIANT: Record<RequirementStatus, BadgeVariant> = {
  DRAFT: 'neutral',
  PENDING_HOD_APPROVAL: 'warning',
  HOD_REJECTED: 'danger',
  APPROVED: 'success',
  QUOTATION_COLLECTION: 'info',
  QUOTATION_COMPARISON: 'info',
  QUOTATION_SELECTED: 'primary',
  PO_ISSUED: 'primary',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  CLOSED: 'neutral',
};
