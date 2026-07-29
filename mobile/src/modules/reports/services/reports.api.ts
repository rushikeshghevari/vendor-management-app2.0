import { baseApi } from '@api/index';

/**
 * Reports module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Reports screens need server data.
 */
export const reportsApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
