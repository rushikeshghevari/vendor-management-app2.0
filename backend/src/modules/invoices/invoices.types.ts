import type { InvoiceSortableField } from './invoices.constants';
import type { InvoiceStatus } from './invoices.model';

/**
 * Invoices module — domain types.
 */
export interface InvoiceListFilters {
  page: number;
  limit: number;
  status?: InvoiceStatus | undefined;
  purchaseOrder?: string | undefined;
  vendor?: string | undefined;
  department?: string | undefined;
  sortBy?: InvoiceSortableField | undefined;
  sortOrder: 'asc' | 'desc';
}
