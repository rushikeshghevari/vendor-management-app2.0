import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  CreateGrnRequest,
  GrnActivityEntry,
  GrnDetail,
  GrnEligibility,
  GrnListParams,
  GrnListResult,
  RejectGrnRequest,
  VerifyGrnRequest,
} from '../types/grn.types';

const GRN_URL = ApiEndpoints.grn;

/**
 * Grn module — RTK Query endpoints.
 *
 * Same list/detail + `LIST` tag pattern as `purchase-orders.api.ts`. Every
 * mutation that changes a GRN's state (create/verify/reject) also
 * invalidates the owning `PurchaseOrders` entry and `Dashboard` — a GRN's
 * existence/status affects what the Purchase Order Details screen can
 * still do (e.g. remaining pending quantity) and any dashboard count that
 * depends on it.
 */
export const grnApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getGrnEligibility: builder.query<GrnEligibility, string>({
      query: (purchaseOrderId) => ({ url: `${GRN_URL}/eligibility/${purchaseOrderId}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<GrnEligibility>) => response.data,
      providesTags: (_result, _error, purchaseOrderId) => [{ type: 'Grn', id: `eligibility-${purchaseOrderId}` }],
    }),

    createGrn: builder.mutation<GrnDetail, { purchaseOrderId: string; data: CreateGrnRequest }>({
      query: ({ purchaseOrderId, data }) => ({ url: `${GRN_URL}/from-purchase-order/${purchaseOrderId}`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<GrnDetail>) => response.data,
      invalidatesTags: (_result, _error, { purchaseOrderId }) => [
        { type: 'Grn', id: 'LIST' },
        { type: 'Grn', id: `eligibility-${purchaseOrderId}` },
        { type: 'PurchaseOrders', id: purchaseOrderId },
        { type: 'Dashboard' },
      ],
    }),

    getGrns: builder.query<GrnListResult, GrnListParams | void>({
      query: (params) => ({ url: GRN_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<GrnListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [...result.items.map(({ id }) => ({ type: 'Grn' as const, id })), { type: 'Grn' as const, id: 'LIST' }]
          : [{ type: 'Grn' as const, id: 'LIST' }],
    }),

    getGrnById: builder.query<GrnDetail, string>({
      query: (id) => ({ url: `${GRN_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<GrnDetail>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Grn', id }],
    }),

    verifyGrn: builder.mutation<GrnDetail, { id: string; data: VerifyGrnRequest }>({
      query: ({ id, data }) => ({ url: `${GRN_URL}/${id}/verify`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<GrnDetail>) => response.data,
      invalidatesTags: (result, _error, { id }) => [
        { type: 'Grn', id },
        { type: 'Grn', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
        { type: 'Dashboard' },
        ...(result ? [{ type: 'PurchaseOrders' as const, id: result.purchaseOrder.id }] : []),
      ],
    }),

    rejectGrn: builder.mutation<GrnDetail, { id: string; data: RejectGrnRequest }>({
      query: ({ id, data }) => ({ url: `${GRN_URL}/${id}/reject`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<GrnDetail>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Grn', id },
        { type: 'Grn', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
      ],
    }),

    getGrnActivity: builder.query<GrnActivityEntry[], string>({
      query: (id) => ({ url: `${GRN_URL}/${id}/activity`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<GrnActivityEntry[]>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Grn', id: `activity-${id}` }],
    }),
  }),
});

export const {
  useGetGrnEligibilityQuery,
  useCreateGrnMutation,
  useGetGrnsQuery,
  useGetGrnByIdQuery,
  useVerifyGrnMutation,
  useRejectGrnMutation,
  useGetGrnActivityQuery,
} = grnApi;
