import type { PaymentSortableField } from './payments.constants';
import type { PaymentStatus } from './payments.model';

/**
 * Payments module — domain types.
 */
export interface PaymentListFilters {
  page: number;
  limit: number;
  status?: PaymentStatus | undefined;
  purchaseOrder?: string | undefined;
  vendor?: string | undefined;
  invoice?: string | undefined;
  sortBy?: PaymentSortableField | undefined;
  sortOrder: 'asc' | 'desc';
}
