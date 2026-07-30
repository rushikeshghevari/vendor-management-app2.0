import type { BadgeVariant } from '@components/index';
import type { GrnStatus } from '../types/grn.types';

export const GRN_STATUS_LABEL: Record<GrnStatus, string> = {
  DRAFT: 'Draft',
  PENDING_VERIFICATION: 'Pending Verification',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
  CLOSED: 'Closed',
};

export const GRN_STATUS_BADGE_VARIANT: Record<GrnStatus, BadgeVariant> = {
  DRAFT: 'neutral',
  PENDING_VERIFICATION: 'warning',
  VERIFIED: 'success',
  REJECTED: 'danger',
  CLOSED: 'neutral',
};
