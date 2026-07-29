import { baseApi } from '@api/index';

/**
 * Settings module — RTK Query endpoints.
 *
 * Skeleton only. Injected into the single `baseApi` (see
 * ARCHITECTURE.md) with zero endpoints for now — add them via
 * `.injectEndpoints({ endpoints: (builder) => ({ ... }) })` once the
 * Settings screens need server data.
 */
export const settingsApi = baseApi.injectEndpoints({
  endpoints: () => ({}),
});
