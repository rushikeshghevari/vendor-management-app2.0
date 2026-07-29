import { QuotationStatus } from '@modules/quotations';

/**
 * Dashboard module — constants.
 *
 * A quotation counts as "in play" for the Director Dashboard once it's
 * left Draft (Department User's own workspace) and until it's Finalized
 * (the terminal decision) — Submitted (awaiting Select), Selected
 * (awaiting Finalize), and Not Selected (passed over, but still visible
 * on the requirement until a different quotation is Finalized).
 */
export const ACTIVE_QUOTATION_STATUSES: QuotationStatus[] = [
  QuotationStatus.Submitted,
  QuotationStatus.PendingDirectorApproval,
  QuotationStatus.Selected,
  QuotationStatus.NotSelected,
];
