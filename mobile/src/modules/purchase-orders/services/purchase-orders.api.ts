import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  PurchaseOrderDetail,
  PurchaseOrderEligibility,
  PurchaseOrderListParams,
  PurchaseOrderListResult,
  SendPurchaseOrderRequest,
  SendPurchaseOrderResult,
} from '../types/purchase-orders.types';

const PURCHASE_ORDERS_URL = ApiEndpoints.purchaseOrders;

/**
 * Purchase Orders module — RTK Query endpoints.
 *
 * Same list/detail + `LIST` tag pattern as `quotations.api.ts`. Every
 * mutation that changes a purchase order's status (submit/send/cancel)
 * invalidates `Dashboard` too — the same reasoning `finalizeQuotation`
 * documents there: whichever dashboard is currently mounted must reflect
 * the change immediately, no manual refresh.
 */
export const purchaseOrdersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPurchaseOrderEligibility: builder.query<PurchaseOrderEligibility, string>({
      query: (quotationId) => ({ url: `${PURCHASE_ORDERS_URL}/eligibility/${quotationId}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<PurchaseOrderEligibility>) => response.data,
      providesTags: (_result, _error, quotationId) => [{ type: 'PurchaseOrders', id: `eligibility-${quotationId}` }],
    }),

    createPurchaseOrderFromQuotation: builder.mutation<PurchaseOrderDetail, string>({
      query: (quotationId) => ({ url: `${PURCHASE_ORDERS_URL}/from-quotation/${quotationId}`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<PurchaseOrderDetail>) => response.data,
      invalidatesTags: (_result, _error, quotationId) => [
        { type: 'PurchaseOrders', id: 'LIST' },
        { type: 'PurchaseOrders', id: `eligibility-${quotationId}` },
        { type: 'Dashboard' },
      ],
    }),

    getPurchaseOrders: builder.query<PurchaseOrderListResult, PurchaseOrderListParams | void>({
      query: (params) => ({ url: PURCHASE_ORDERS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<PurchaseOrderListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'PurchaseOrders' as const, id })),
              { type: 'PurchaseOrders' as const, id: 'LIST' },
            ]
          : [{ type: 'PurchaseOrders' as const, id: 'LIST' }],
    }),

    getPurchaseOrderById: builder.query<PurchaseOrderDetail, string>({
      query: (id) => ({ url: `${PURCHASE_ORDERS_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<PurchaseOrderDetail>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'PurchaseOrders', id }],
    }),

    submitPurchaseOrder: builder.mutation<PurchaseOrderDetail, string>({
      query: (id) => ({ url: `${PURCHASE_ORDERS_URL}/${id}/submit`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<PurchaseOrderDetail>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'PurchaseOrders', id },
        { type: 'PurchaseOrders', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
        { type: 'Dashboard' },
      ],
    }),

    sendPurchaseOrderToVendor: builder.mutation<SendPurchaseOrderResult, { id: string; data: SendPurchaseOrderRequest }>({
      query: ({ id, data }) => ({ url: `${PURCHASE_ORDERS_URL}/${id}/send`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<SendPurchaseOrderResult>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'PurchaseOrders', id },
        { type: 'PurchaseOrders', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
      ],
    }),

    cancelPurchaseOrder: builder.mutation<PurchaseOrderDetail, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `${PURCHASE_ORDERS_URL}/${id}/cancel`, method: 'POST', data: { reason } }),
      transformResponse: (response: ApiSuccessResponse<PurchaseOrderDetail>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'PurchaseOrders', id },
        { type: 'PurchaseOrders', id: 'LIST' },
        { type: 'Dashboard' },
      ],
    }),

    getPurchaseOrderActivity: builder.query<{ id: string; description: string; createdAt: string }[], string>({
      query: (id) => ({ url: `${PURCHASE_ORDERS_URL}/${id}/activity`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<{ id: string; description: string; createdAt: string }[]>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'PurchaseOrders', id: `activity-${id}` }],
    }),
  }),
});

export const {
  useGetPurchaseOrderEligibilityQuery,
  useCreatePurchaseOrderFromQuotationMutation,
  useGetPurchaseOrdersQuery,
  useGetPurchaseOrderByIdQuery,
  useSubmitPurchaseOrderMutation,
  useSendPurchaseOrderToVendorMutation,
  useCancelPurchaseOrderMutation,
  useGetPurchaseOrderActivityQuery,
} = purchaseOrdersApi;
