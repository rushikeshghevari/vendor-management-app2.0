/**
 * Invoices module — constants.
 */

/** `INV-2026-000123` — year-wise sequence via the shared `Counter`, zero-padded to 6 digits (matches PO/GRN numbering elsewhere in this system). */
export const INVOICE_NUMBER_SEQUENCE_LENGTH = 6;

export function formatInvoiceNumber(year: number, seq: number): string {
  return `INV-${year}-${String(seq).padStart(INVOICE_NUMBER_SEQUENCE_LENGTH, '0')}`;
}

/** Fields the list endpoint may sort by — whitelisted so `sortBy` can never reach `.sort()` unvalidated. */
export const INVOICE_SORTABLE_FIELDS = ['invoiceNumber', 'invoiceDate', 'dueDate', 'totalAmount', 'status', 'createdAt'] as const;
export type InvoiceSortableField = (typeof INVOICE_SORTABLE_FIELDS)[number];
export const DEFAULT_INVOICE_SORT_FIELD: InvoiceSortableField = 'createdAt';
