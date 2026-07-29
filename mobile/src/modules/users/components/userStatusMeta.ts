import type { BadgeVariant } from '@components/index';
import type { UserStatus } from '../types/users.types';

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

export const USER_STATUS_BADGE_VARIANT: Record<UserStatus, BadgeVariant> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  ARCHIVED: 'warning',
};
