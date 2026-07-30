import type { GrnSortableField } from './grn.constants';
import type { GrnStatus } from './grn.model';

/**
 * Grn module — domain types.
 */
export interface GrnListFilters {
  page: number;
  limit: number;
  status?: GrnStatus | undefined;
  purchaseOrder?: string | undefined;
  vendor?: string | undefined;
  department?: string | undefined;
  sortBy?: GrnSortableField | undefined;
  sortOrder: 'asc' | 'desc';
}
