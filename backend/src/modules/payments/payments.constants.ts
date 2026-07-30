/**
 * Payments module — constants.
 */

/** `PAY-2026-000123` — year-wise sequence via the shared `Counter`, zero-padded to 6 digits (matches PO/GRN/Invoice numbering elsewhere in this system). */
export const PAYMENT_NUMBER_SEQUENCE_LENGTH = 6;

export function formatPaymentNumber(year: number, seq: number): string {
  return `PAY-${year}-${String(seq).padStart(PAYMENT_NUMBER_SEQUENCE_LENGTH, '0')}`;
}

/** Fields the list endpoint may sort by — whitelisted so `sortBy` can never reach `.sort()` unvalidated. */
export const PAYMENT_SORTABLE_FIELDS = ['paymentNumber', 'paymentDate', 'amount', 'status', 'createdAt'] as const;
export type PaymentSortableField = (typeof PAYMENT_SORTABLE_FIELDS)[number];
export const DEFAULT_PAYMENT_SORT_FIELD: PaymentSortableField = 'createdAt';

/** Payment proof upload field name + max file count — mirrors `quotations.constants.ts`'s `MAX_FILES_PER_ATTACHMENT`. */
export const PAYMENT_PROOF_FIELD_NAME = 'proof';
export const MAX_PAYMENT_PROOF_FILES = 3;
