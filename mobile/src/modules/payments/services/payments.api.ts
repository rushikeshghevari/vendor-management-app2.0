import { baseApi } from '@api/index';

/**
 * Payments module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Payments screens need server data.
 */
export const paymentsApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
