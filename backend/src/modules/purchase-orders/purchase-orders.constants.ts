/**
 * Purchase Orders module — constants.
 */

/** `PO-2026-000123` — year-wise sequence via the shared `Counter`, zero-padded to 6 digits (matches `formatRequirementNumber`/quotation numbering elsewhere in this system). */
export const PO_NUMBER_SEQUENCE_LENGTH = 6;

export function formatPurchaseOrderNumber(year: number, seq: number): string {
  return `PO-${year}-${String(seq).padStart(PO_NUMBER_SEQUENCE_LENGTH, '0')}`;
}

/** Indian financial year (April–March) a given date falls in, e.g. `"2026-27"` — display-only, independent of the calendar-year `Counter` sequence `formatPurchaseOrderNumber` uses. */
export function getIndianFinancialYear(date: Date): string {
  const month = date.getMonth();
  const calendarYear = date.getFullYear();
  const startYear = month >= 3 ? calendarYear : calendarYear - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

/** Fields the list endpoint may sort by — whitelisted so `sortBy` can never reach `.sort()` unvalidated. */
export const PURCHASE_ORDER_SORTABLE_FIELDS = ['poNumber', 'poDate', 'totalAmount', 'status', 'createdAt'] as const;
export type PurchaseOrderSortableField = (typeof PURCHASE_ORDER_SORTABLE_FIELDS)[number];
export const DEFAULT_PURCHASE_ORDER_SORT_FIELD: PurchaseOrderSortableField = 'createdAt';

/**
 * Statuses a purchase order can still be cancelled from — "Editing is NOT
 * allowed. If correction is required, Department User can only Cancel."
 * Deliberately stops at SUBMITTED: once a PO has actually gone out to the
 * vendor (SENT_TO_VENDOR) — or been accepted/rejected by them, which can't
 * happen without having been sent first — cancellation is no longer
 * offered; a fresh PO with a new number must be raised instead. See
 * `PurchaseOrdersService.cancel`'s own doc comment for the second,
 * independent restriction (no existing GRN/Invoice/Payment).
 */
export const CANCELLABLE_PURCHASE_ORDER_STATUSES = ['DRAFT', 'SUBMITTED'] as const;
