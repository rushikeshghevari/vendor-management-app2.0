import type { BadgeVariant } from '@components/index';
import type { VendorStatus, VendorType } from '../types/vendors.types';

export const VENDOR_STATUS_LABEL: Record<VendorStatus, string> = {
  PENDING_VERIFICATION: 'Pending Verification',
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  BLACKLISTED: 'Blacklisted',
};

export const VENDOR_STATUS_BADGE_VARIANT: Record<VendorStatus, BadgeVariant> = {
  PENDING_VERIFICATION: 'warning',
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  BLACKLISTED: 'danger',
};

export const VENDOR_TYPE_LABEL: Record<VendorType, string> = {
  MANUFACTURER: 'Manufacturer',
  DISTRIBUTOR: 'Distributor',
  SERVICE_PROVIDER: 'Service Provider',
  CONTRACTOR: 'Contractor',
  RETAILER: 'Retailer',
  OTHER: 'Other',
};
