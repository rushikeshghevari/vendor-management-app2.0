import type { QuotationStatus } from './quotations.model';

/**
 * Quotations module — domain types.
 *
 * Decoupled from both the Mongoose document shape and the HTTP DTOs — what
 * `QuotationsService`/`ComparisonService` actually consume, built by the
 * controller from validated (but still HTTP-shaped) query/body input.
 */
export interface QuotationListFilters {
  page: number;
  limit: number;
  requirement?: string | undefined;
  vendor?: string | undefined;
  status?: QuotationStatus | undefined;
  sortOrder: 'asc' | 'desc';
}
