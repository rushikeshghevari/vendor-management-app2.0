import { baseApi } from '@api/index';

/**
 * Grn module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Grn screens need server data.
 */
export const grnApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
