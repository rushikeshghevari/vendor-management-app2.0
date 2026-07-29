import type { BadgeVariant } from '@components/index';
import type { DepartmentStatus } from '../types/departments.types';

export const DEPARTMENT_STATUS_LABEL: Record<DepartmentStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

export const DEPARTMENT_STATUS_BADGE_VARIANT: Record<DepartmentStatus, BadgeVariant> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  ARCHIVED: 'warning',
};

export const DEPARTMENT_STATUSES: DepartmentStatus[] = ['ACTIVE', 'INACTIVE', 'ARCHIVED'];
