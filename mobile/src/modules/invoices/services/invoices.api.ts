import { baseApi } from '@api/index';

/**
 * Invoices module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Invoices screens need server data.
 */
export const invoicesApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
