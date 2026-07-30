import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  CreateInvoiceRequest,
  InvoiceActivityEntry,
  InvoiceDetail,
  InvoiceEligibility,
  InvoiceListParams,
  InvoiceListResult,
  RejectInvoiceRequest,
  VerifyInvoiceRequest,
} from '../types/invoices.types';

const INVOICES_URL = ApiEndpoints.invoices;

/**
 * Invoices module — RTK Query endpoints.
 *
 * Same list/detail + `LIST` tag pattern as `grn.api.ts`. Every mutation
 * that changes an invoice's state (create/submit/verify/reject) also
 * invalidates the owning `PurchaseOrders` entry and `Dashboard`.
 */
export const invoicesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getInvoiceEligibility: builder.query<InvoiceEligibility, string>({
      query: (grnId) => ({ url: `${INVOICES_URL}/eligibility/${grnId}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<InvoiceEligibility>) => response.data,
      providesTags: (_result, _error, grnId) => [{ type: 'Invoices', id: `eligibility-${grnId}` }],
    }),

    createInvoice: builder.mutation<InvoiceDetail, { grnId: string; data: CreateInvoiceRequest }>({
      query: ({ grnId, data }) => ({ url: `${INVOICES_URL}/from-grn/${grnId}`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<InvoiceDetail>) => response.data,
      invalidatesTags: (result, _error, { grnId }) => [
        { type: 'Invoices', id: 'LIST' },
        { type: 'Invoices', id: `eligibility-${grnId}` },
        { type: 'Dashboard' },
        ...(result ? [{ type: 'PurchaseOrders' as const, id: result.purchaseOrder.id }] : []),
      ],
    }),

    getInvoices: builder.query<InvoiceListResult, InvoiceListParams | void>({
      query: (params) => ({ url: INVOICES_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<InvoiceListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [...result.items.map(({ id }) => ({ type: 'Invoices' as const, id })), { type: 'Invoices' as const, id: 'LIST' }]
          : [{ type: 'Invoices' as const, id: 'LIST' }],
    }),

    getInvoiceById: builder.query<InvoiceDetail, string>({
      query: (id) => ({ url: `${INVOICES_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<InvoiceDetail>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Invoices', id }],
    }),

    submitInvoice: builder.mutation<InvoiceDetail, string>({
      query: (id) => ({ url: `${INVOICES_URL}/${id}/submit`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<InvoiceDetail>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'Invoices', id },
        { type: 'Invoices', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
        { type: 'Dashboard' },
      ],
    }),

    verifyInvoice: builder.mutation<InvoiceDetail, { id: string; data: VerifyInvoiceRequest }>({
      query: ({ id, data }) => ({ url: `${INVOICES_URL}/${id}/verify`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<InvoiceDetail>) => response.data,
      invalidatesTags: (result, _error, { id }) => [
        { type: 'Invoices', id },
        { type: 'Invoices', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
        { type: 'Dashboard' },
        ...(result ? [{ type: 'PurchaseOrders' as const, id: result.purchaseOrder.id }] : []),
      ],
    }),

    rejectInvoice: builder.mutation<InvoiceDetail, { id: string; data: RejectInvoiceRequest }>({
      query: ({ id, data }) => ({ url: `${INVOICES_URL}/${id}/reject`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<InvoiceDetail>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Invoices', id },
        { type: 'Invoices', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
      ],
    }),

    getInvoiceActivity: builder.query<InvoiceActivityEntry[], string>({
      query: (id) => ({ url: `${INVOICES_URL}/${id}/activity`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<InvoiceActivityEntry[]>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Invoices', id: `activity-${id}` }],
    }),
  }),
});

export const {
  useGetInvoiceEligibilityQuery,
  useCreateInvoiceMutation,
  useGetInvoicesQuery,
  useGetInvoiceByIdQuery,
  useSubmitInvoiceMutation,
  useVerifyInvoiceMutation,
  useRejectInvoiceMutation,
  useGetInvoiceActivityQuery,
} = invoicesApi;
