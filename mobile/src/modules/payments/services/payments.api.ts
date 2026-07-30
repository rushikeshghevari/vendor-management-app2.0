import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  CreatePaymentRequest,
  PaymentActivityEntry,
  PaymentDetail,
  PaymentEligibility,
  PaymentListParams,
  PaymentListResult,
} from '../types/payments.types';

const PAYMENTS_URL = ApiEndpoints.payments;
const MULTIPART_HEADERS = { 'Content-Type': 'multipart/form-data' } as const;

/**
 * Payments module — RTK Query endpoints.
 *
 * `createPayment` sends `multipart/form-data` via the shared Axios
 * instance — same pattern `quotations.api.ts`'s own `uploadQuotationAttachment`
 * uses for its file fields. Every mutation that changes a payment's state
 * also invalidates the owning `Invoices` entry and `Dashboard`.
 */
export const paymentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPaymentEligibility: builder.query<PaymentEligibility, string>({
      query: (invoiceId) => ({ url: `${PAYMENTS_URL}/eligibility/${invoiceId}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<PaymentEligibility>) => response.data,
      providesTags: (_result, _error, invoiceId) => [{ type: 'Payments', id: `eligibility-${invoiceId}` }],
    }),

    createPayment: builder.mutation<PaymentDetail, { invoiceId: string; data: CreatePaymentRequest }>({
      query: ({ invoiceId, data }) => {
        const formData = new FormData();
        formData.append('paymentMethod', data.paymentMethod);
        formData.append('transactionReference', data.transactionReference);
        formData.append('paymentDate', data.paymentDate);
        if (data.remarks) {
          formData.append('remarks', data.remarks);
        }
        for (const file of data.files) {
          formData.append(
            'proof',
            { uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream' } as unknown as Blob,
          );
        }
        return { url: `${PAYMENTS_URL}/from-invoice/${invoiceId}`, method: 'POST', data: formData, headers: MULTIPART_HEADERS };
      },
      transformResponse: (response: ApiSuccessResponse<PaymentDetail>) => response.data,
      invalidatesTags: (_result, _error, { invoiceId }) => [
        { type: 'Payments', id: 'LIST' },
        { type: 'Payments', id: `eligibility-${invoiceId}` },
        { type: 'Invoices', id: invoiceId },
        { type: 'Dashboard' },
      ],
    }),

    getPayments: builder.query<PaymentListResult, PaymentListParams | void>({
      query: (params) => ({ url: PAYMENTS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<PaymentListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [...result.items.map(({ id }) => ({ type: 'Payments' as const, id })), { type: 'Payments' as const, id: 'LIST' }]
          : [{ type: 'Payments' as const, id: 'LIST' }],
    }),

    getPaymentById: builder.query<PaymentDetail, string>({
      query: (id) => ({ url: `${PAYMENTS_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<PaymentDetail>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Payments', id }],
    }),

    releasePayment: builder.mutation<PaymentDetail, string>({
      query: (id) => ({ url: `${PAYMENTS_URL}/${id}/release`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<PaymentDetail>) => response.data,
      invalidatesTags: (result, _error, id) => [
        { type: 'Payments', id },
        { type: 'Payments', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
        { type: 'Dashboard' },
        ...(result ? [{ type: 'Invoices' as const, id: result.invoice.id }] : []),
      ],
    }),

    getPaymentActivity: builder.query<PaymentActivityEntry[], string>({
      query: (id) => ({ url: `${PAYMENTS_URL}/${id}/activity`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<PaymentActivityEntry[]>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Payments', id: `activity-${id}` }],
    }),
  }),
});

export const {
  useGetPaymentEligibilityQuery,
  useCreatePaymentMutation,
  useGetPaymentsQuery,
  useGetPaymentByIdQuery,
  useReleasePaymentMutation,
  useGetPaymentActivityQuery,
} = paymentsApi;
