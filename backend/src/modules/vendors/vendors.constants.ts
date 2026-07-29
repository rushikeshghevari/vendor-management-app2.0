/**
 * Vendors module — constants.
 */

export const VENDOR_SORTABLE_FIELDS = ['companyName', 'vendorCode', 'createdAt'] as const;
export type VendorSortableField = (typeof VENDOR_SORTABLE_FIELDS)[number];
export const DEFAULT_VENDOR_SORT_FIELD: VendorSortableField = 'companyName';

/** `VEN000123` — flat (non-year-wise, per `COUNTERS_SEED`) sequence via the shared `Counter`. A vendor is a permanent master record, not a per-year document like a requirement/quotation/PO, so its code has no year segment. */
export const VENDOR_CODE_SEQUENCE_LENGTH = 6;

export function formatVendorCode(seq: number): string {
  return `VEN${String(seq).padStart(VENDOR_CODE_SEQUENCE_LENGTH, '0')}`;
}
