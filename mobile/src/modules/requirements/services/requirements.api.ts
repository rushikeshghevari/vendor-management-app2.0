import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  CreateRequirementRequest,
  RejectRequirementRequest,
  RequirementDetail,
  RequirementItemInput,
  RequirementListParams,
  RequirementListResult,
  UpdateRequirementRequest,
} from '../types/requirements.types';

const REQUIREMENTS_URL = ApiEndpoints.requirements;

/**
 * Requirements module — RTK Query endpoints. Real, wired to
 * `backend/src/modules/requirements` (no longer mock-backed — see this
 * file's own git history for the earlier `MOCK_REQUIREMENTS`-based
 * version, from before that backend module had any routes).
 */
export const requirementsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getRequirements: builder.query<RequirementListResult, RequirementListParams | void>({
      query: (params) => ({ url: REQUIREMENTS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<RequirementListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'Requirements' as const, id })),
              { type: 'Requirements' as const, id: 'LIST' },
            ]
          : [{ type: 'Requirements' as const, id: 'LIST' }],
    }),

    getRequirementById: builder.query<RequirementDetail, string>({
      query: (id) => ({ url: `${REQUIREMENTS_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Requirements', id }],
    }),

    createRequirement: builder.mutation<RequirementDetail, CreateRequirementRequest>({
      query: (data) => ({ url: REQUIREMENTS_URL, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      invalidatesTags: [{ type: 'Requirements', id: 'LIST' }],
    }),

    updateRequirement: builder.mutation<RequirementDetail, { id: string; data: UpdateRequirementRequest }>({
      query: ({ id, data }) => ({ url: `${REQUIREMENTS_URL}/${id}`, method: 'PUT', data }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Requirements', id },
        { type: 'Requirements', id: 'LIST' },
      ],
    }),

    addRequirementItem: builder.mutation<RequirementDetail, { requirementId: string; data: RequirementItemInput }>({
      query: ({ requirementId, data }) => ({ url: `${REQUIREMENTS_URL}/${requirementId}/items`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      invalidatesTags: (_result, _error, { requirementId }) => [{ type: 'Requirements', id: requirementId }],
    }),

    deleteRequirementItem: builder.mutation<RequirementDetail, { requirementId: string; itemId: string }>({
      query: ({ requirementId, itemId }) => ({
        url: `${REQUIREMENTS_URL}/${requirementId}/items/${itemId}`,
        method: 'DELETE',
      }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      invalidatesTags: (_result, _error, { requirementId }) => [{ type: 'Requirements', id: requirementId }],
    }),

    submitRequirement: builder.mutation<RequirementDetail, string>({
      query: (id) => ({ url: `${REQUIREMENTS_URL}/${id}/submit`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'Requirements', id },
        { type: 'Requirements', id: 'LIST' },
      ],
    }),

    approveRequirement: builder.mutation<RequirementDetail, string>({
      query: (id) => ({ url: `${REQUIREMENTS_URL}/${id}/approve`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'Requirements', id },
        { type: 'Requirements', id: 'LIST' },
      ],
    }),

    rejectRequirement: builder.mutation<RequirementDetail, { id: string; data: RejectRequirementRequest }>({
      query: ({ id, data }) => ({ url: `${REQUIREMENTS_URL}/${id}/reject`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Requirements', id },
        { type: 'Requirements', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useGetRequirementsQuery,
  useGetRequirementByIdQuery,
  useCreateRequirementMutation,
  useUpdateRequirementMutation,
  useAddRequirementItemMutation,
  useDeleteRequirementItemMutation,
  useSubmitRequirementMutation,
  useApproveRequirementMutation,
  useRejectRequirementMutation,
} = requirementsApi;
