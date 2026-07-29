import { baseApi } from '@api/index';

/**
 * Director module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Director screens need server data.
 */
export const directorApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
