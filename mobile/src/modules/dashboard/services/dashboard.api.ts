import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  AccountsDashboardSummary,
  ApprovedQuotation,
  DashboardOverview,
  DepartmentDashboardSummary,
  DirectorDashboardSummary,
  DirectorPendingRequirementListResult,
  RecentActivity,
} from '../types/dashboard.types';
import { MOCK_DASHBOARD_OVERVIEW } from './dashboard.mock';

const DASHBOARD_URL = ApiEndpoints.dashboard;

export const dashboardApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDashboardOverview: builder.query<DashboardOverview, void>({
      queryFn: async () => {
        await new Promise((resolve) => setTimeout(resolve, 350));
        return { data: MOCK_DASHBOARD_OVERVIEW };
      },
      providesTags: ['Dashboard'],
    }),

    getDepartmentDashboardSummary: builder.query<DepartmentDashboardSummary, void>({
      query: () => ({ url: `${DASHBOARD_URL}/department/summary`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<DepartmentDashboardSummary>) => response.data,
      providesTags: ['Dashboard', 'Requirements', 'Quotations'],
    }),

    getAccountsDashboardSummary: builder.query<AccountsDashboardSummary, void>({
      query: () => ({ url: `${DASHBOARD_URL}/accounts/summary`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<AccountsDashboardSummary>) => response.data,
      providesTags: ['Dashboard', 'Vendors'],
    }),

    getApprovedQuotations: builder.query<ApprovedQuotation[], void>({
      query: () => ({ url: `${DASHBOARD_URL}/approved-quotations`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<ApprovedQuotation[]>) => response.data,
      providesTags: ['Dashboard', 'Quotations', 'Vendors'],
    }),

    getRecentActivities: builder.query<RecentActivity[], void>({
      query: () => ({ url: `${DASHBOARD_URL}/activities`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<RecentActivity[]>) => response.data,
      providesTags: ['Dashboard', 'Requirements', 'Quotations', 'Vendors'],
    }),

    // ---- Director Dashboard ---------------------------------------------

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
  useGetDepartmentDashboardSummaryQuery,
  useGetAccountsDashboardSummaryQuery,
  useGetApprovedQuotationsQuery,
  useGetRecentActivitiesQuery,
  useGetDirectorDashboardSummaryQuery,
  useGetDirectorPendingRequirementsQuery,
} = dashboardApi;
