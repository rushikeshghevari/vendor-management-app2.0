/**
 * Grn module — constants.
 */

/** `GRN-2026-000123` — year-wise sequence via the shared `Counter`, zero-padded to 6 digits (matches PO/requirement/quotation numbering elsewhere in this system). */
export const GRN_NUMBER_SEQUENCE_LENGTH = 6;

export function formatGrnNumber(year: number, seq: number): string {
  return `GRN-${year}-${String(seq).padStart(GRN_NUMBER_SEQUENCE_LENGTH, '0')}`;
}

/** Fields the list endpoint may sort by — whitelisted so `sortBy` can never reach `.sort()` unvalidated. */
export const GRN_SORTABLE_FIELDS = ['grnNumber', 'receivedDate', 'status', 'createdAt'] as const;
export type GrnSortableField = (typeof GRN_SORTABLE_FIELDS)[number];
export const DEFAULT_GRN_SORT_FIELD: GrnSortableField = 'createdAt';
