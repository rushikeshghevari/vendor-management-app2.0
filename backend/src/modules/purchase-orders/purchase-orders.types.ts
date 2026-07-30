import type { PurchaseOrderSortableField } from './purchase-orders.constants';
import type { PurchaseOrderStatus } from './purchase-orders.model';

/**
 * Purchase Orders module — domain types.
 */
export interface PurchaseOrderListFilters {
  page: number;
  limit: number;
  status?: PurchaseOrderStatus | undefined;
  department?: string | undefined;
  vendor?: string | undefined;
  requirement?: string | undefined;
  sortBy?: PurchaseOrderSortableField | undefined;
  sortOrder: 'asc' | 'desc';
}
