import { baseApi } from '@api/index';

/**
 * Purchase Orders module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Purchase Orders screens need server data.
 */
export const purchaseOrdersApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
