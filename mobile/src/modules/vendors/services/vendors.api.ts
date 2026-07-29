import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  CreateVendorRequest,
  InviteVendorRequest,
  InviteVendorResponse,
  UpdateVendorStatusRequest,
  VendorDetail,
  VendorDocument,
  VendorListParams,
  VendorListResult,
  VendorCheckParams,
  VendorCheckResult,
} from '../types/vendors.types';

const VENDORS_URL = ApiEndpoints.vendors;

/**
 * Vendors module — RTK Query endpoints. Real, wired to
 * `backend/src/modules/vendors` (list/detail/create/status/documents/
 * invite) — this module was a placeholder screen with zero endpoints
 * before that backend had any routes.
 */
export const vendorsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getVendors: builder.query<VendorListResult, VendorListParams | void>({
      query: (params) => ({ url: VENDORS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<VendorListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'Vendors' as const, id })),
              { type: 'Vendors' as const, id: 'LIST' },
            ]
          : [{ type: 'Vendors' as const, id: 'LIST' }],
    }),

    getVendorById: builder.query<VendorDetail, string>({
      query: (id) => ({ url: `${VENDORS_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<VendorDetail>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Vendors', id }],
    }),

    createVendor: builder.mutation<VendorDetail, CreateVendorRequest>({
      query: (data) => ({ url: VENDORS_URL, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<VendorDetail>) => response.data,
      invalidatesTags: [{ type: 'Vendors', id: 'LIST' }],
    }),

    updateVendorStatus: builder.mutation<VendorDetail, { id: string; data: UpdateVendorStatusRequest }>({
      query: ({ id, data }) => ({ url: `${VENDORS_URL}/${id}/status`, method: 'PATCH', data }),
      transformResponse: (response: ApiSuccessResponse<VendorDetail>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Vendors', id },
        { type: 'Vendors', id: 'LIST' },
      ],
    }),

    inviteVendor: builder.mutation<InviteVendorResponse, { id: string; data: InviteVendorRequest }>({
      query: ({ id, data }) => ({ url: `${VENDORS_URL}/${id}/invite`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<InviteVendorResponse>) => response.data,
    }),

    listVendorDocuments: builder.query<VendorDocument[], string>({
      query: (vendorId) => ({ url: `${VENDORS_URL}/${vendorId}/documents`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<VendorDocument[]>) => response.data,
      providesTags: (_result, _error, vendorId) => [{ type: 'Vendors', id: `documents-${vendorId}` }],
    }),

    uploadVendorDocument: builder.mutation<
      VendorDocument,
      { vendorId: string; documentType: string; expiryDate?: string | null; file: { uri: string; name: string; mimeType: string } }
    >({
      query: ({ vendorId, documentType, expiryDate, file }) => {
        const formData = new FormData();
        formData.append('documentType', documentType);
        if (expiryDate) formData.append('expiryDate', expiryDate);
        formData.append('file', { uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream' } as unknown as Blob);
        return {
          url: `${VENDORS_URL}/${vendorId}/documents`,
          method: 'POST',
          data: formData,
          headers: { 'Content-Type': 'multipart/form-data' },
        };
      },
      transformResponse: (response: ApiSuccessResponse<VendorDocument>) => response.data,
      invalidatesTags: (_result, _error, { vendorId }) => [{ type: 'Vendors', id: `documents-${vendorId}` }],
    }),

    verifyVendorDocument: builder.mutation<VendorDocument, { vendorId: string; documentId: string }>({
      query: ({ vendorId, documentId }) => ({
        url: `${VENDORS_URL}/${vendorId}/documents/${documentId}/verify`,
        method: 'POST',
      }),
      transformResponse: (response: ApiSuccessResponse<VendorDocument>) => response.data,
      invalidatesTags: (_result, _error, { vendorId }) => [{ type: 'Vendors', id: `documents-${vendorId}` }],
    }),

    checkExistingVendor: builder.mutation<VendorCheckResult, VendorCheckParams>({
      query: (data) => ({ url: `${VENDORS_URL}/check-existing`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<VendorCheckResult>) => response.data,
    }),

    getPendingSubmissions: builder.query<VendorDetail[], void>({
      query: () => ({ url: `${VENDORS_URL}/submissions/pending`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<VendorDetail[]>) => response.data,
      providesTags: [{ type: 'Vendors', id: 'SUBMISSIONS_PENDING' }],
    }),

    approveOnboarding: builder.mutation<VendorDetail, { id: string }>({
      query: ({ id }) => ({ url: `${VENDORS_URL}/${id}/approve-onboarding`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<VendorDetail>) => response.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: 'Vendors', id },
        { type: 'Vendors', id: 'LIST' },
        { type: 'Vendors', id: 'SUBMISSIONS_PENDING' },
      ],
    }),

    rejectOnboarding: builder.mutation<VendorDetail, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `${VENDORS_URL}/${id}/reject-onboarding`, method: 'POST', data: { reason } }),
      transformResponse: (response: ApiSuccessResponse<VendorDetail>) => response.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: 'Vendors', id },
        { type: 'Vendors', id: 'LIST' },
        { type: 'Vendors', id: 'SUBMISSIONS_PENDING' },
      ],
    }),

    requestVendorChanges: builder.mutation<{ portalUrl: string; tokenExpiresAt: string }, { id: string; remarks: string }>({
      query: ({ id, remarks }) => ({ url: `${VENDORS_URL}/${id}/request-changes`, method: 'POST', data: { remarks } }),
      transformResponse: (response: ApiSuccessResponse<{ portalUrl: string; tokenExpiresAt: string }>) => response.data,
      invalidatesTags: (_res, _err, { id }) => [
        { type: 'Vendors', id },
        { type: 'Vendors', id: 'SUBMISSIONS_PENDING' },
      ],
    }),

    validateVendorPortalToken: builder.query<any, string>({
      query: (token) => ({ url: `/vendor-portal/${token}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<any>) => response.data,
    }),

    submitVendorPortalOnboarding: builder.mutation<
      { success: boolean; vendorCode: string; message: string },
      { token: string; formData: FormData }
    >({
      query: ({ token, formData }) => ({
        url: `/vendor-portal/${token}/submit`,
        method: 'POST',
        data: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
      }),
      transformResponse: (response: ApiSuccessResponse<{ success: boolean; vendorCode: string; message: string }>) =>
        response.data,
    }),
  }),
});

export const {
  useGetVendorsQuery,
  useGetVendorByIdQuery,
  useCreateVendorMutation,
  useUpdateVendorStatusMutation,
  useInviteVendorMutation,
  useListVendorDocumentsQuery,
  useUploadVendorDocumentMutation,
  useVerifyVendorDocumentMutation,
  useCheckExistingVendorMutation,
  useGetPendingSubmissionsQuery,
  useApproveOnboardingMutation,
  useRejectOnboardingMutation,
  useRequestVendorChangesMutation,
  useValidateVendorPortalTokenQuery,
  useSubmitVendorPortalOnboardingMutation,
} = vendorsApi;
