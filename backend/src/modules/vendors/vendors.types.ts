import type { VendorStatus, VendorType } from './vendors.model';

/**
 * Vendors module — domain types.
 */
export interface VendorListFilters {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: VendorStatus | undefined;
  vendorType?: VendorType | undefined;
  category?: string | undefined;
}
