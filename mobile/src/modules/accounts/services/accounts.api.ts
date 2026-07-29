import { baseApi } from '@api/index';

/**
 * Accounts module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Accounts screens need server data.
 */
export const accountsApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
