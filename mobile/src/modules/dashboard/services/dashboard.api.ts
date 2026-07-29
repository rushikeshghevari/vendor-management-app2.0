import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  DashboardOverview,
  DirectorDashboardSummary,
  DirectorPendingRequirementListResult,
} from '../types/dashboard.types';
import { MOCK_DASHBOARD_OVERVIEW } from './dashboard.mock';

const DASHBOARD_URL = ApiEndpoints.dashboard;

/**
 * Dashboard module — RTK Query endpoints.
 *
 * `getDashboardOverview` uses `queryFn` instead of `query` because the
 * backend route (`GET /dashboard/overview`) doesn't exist yet —
 * `backend/src/modules/dashboard` is still skeleton. It's still a real
 * RTK Query endpoint (same generated hook, same cache/loading/error
 * behavior as every other endpoint in this app), so once the backend
 * lands, swapping this `queryFn` for
 * `query: () => ({ url: `${ApiEndpoints.dashboard}/overview` })` is the
 * only change needed — nothing downstream (the screen, its components)
 * has to know the difference.
 */
export const dashboardApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDashboardOverview: builder.query<DashboardOverview, void>({
      queryFn: async () => {
        await new Promise((resolve) => setTimeout(resolve, 350));
        return { data: MOCK_DASHBOARD_OVERVIEW };
      },
      providesTags: ['Dashboard'],
    }),

    // ---- Director Dashboard ---------------------------------------------
    //
    // Real endpoints — `backend/src/modules/dashboard` is implemented for
    // this part (unlike `getDashboardOverview` above, still mock-backed).

    getDirectorDashboardSummary: builder.query<DirectorDashboardSummary, void>({
      query: () => ({ url: `${DASHBOARD_URL}/director/summary`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<DirectorDashboardSummary>) => response.data,
      providesTags: ['Dashboard'],
    }),

    getDirectorPendingRequirements: builder.query<
      DirectorPendingRequirementListResult,
      { page?: number; limit?: number } | void
    >({
      query: (params) => ({
        url: `${DASHBOARD_URL}/director/pending-requirements`,
        method: 'GET',
        params: params ?? undefined,
      }),
      transformResponse: (response: ApiSuccessResponse<DirectorPendingRequirementListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'Director' as const, id })),
              { type: 'Director' as const, id: 'PENDING_LIST' },
            ]
          : [{ type: 'Director' as const, id: 'PENDING_LIST' }],
    }),
  }),
});

export const {
  useGetDashboardOverviewQuery,
  useGetDirectorDashboardSummaryQuery,
  useGetDirectorPendingRequirementsQuery,
} = dashboardApi;
