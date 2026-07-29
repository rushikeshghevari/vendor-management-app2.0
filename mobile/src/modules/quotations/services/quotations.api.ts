import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse, PaginatedResult } from '@app-types/index';
import type {
  ActivityLogEntry,
  Comparison,
  ComparisonQueryParams,
  CreateManualQuotationRequest,
  GenerateVendorLinkRequest,
  LinkVendorRequest,
  PickedFile,
  PortalLinkResult,
  Quotation,
  QuotationAttachment,
  QuotationFieldsInput,
  QuotationListParams,
  QuotationListResult,
  RejectQuotationRequest,
  RequirementDetail,
  RequirementOption,
  SubmitQuotationsResult,
  UpdateQuotationRequest,
  UploadManualAttachmentRequest,
  VendorOption,
} from '../types/quotations.types';

const QUOTATIONS_URL = ApiEndpoints.quotations;
const REQUIREMENTS_URL = ApiEndpoints.requirements;
const VENDORS_URL = ApiEndpoints.vendors;
const MULTIPART_HEADERS = { 'Content-Type': 'multipart/form-data' } as const;

/** RN's `FormData.append` accepts a `{uri, name, type}` file descriptor at runtime — the DOM `Blob` type in `@types/react-native`'s FormData signature doesn't model that, hence the cast every call site needs. */
function appendPickedFiles(formData: FormData, files: PickedFile[]): void {
  for (const file of files) {
    formData.append(
      'files',
      { uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream' } as unknown as Blob,
    );
  }
}

/**
 * Quotations module — RTK Query endpoints.
 *
 * Upload endpoints send `multipart/form-data` via the shared Axios
 * instance (see `api/axiosBaseQuery.ts`'s `headers` passthrough, added
 * for this) rather than JSON — everything else follows the standard
 * `departments.api.ts` list/detail + `LIST` tag pattern.
 */
export const quotationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ---- Attachments (upload / AI review) --------------------------------

    uploadQuotationAttachment: builder.mutation<
      QuotationAttachment,
      { requirementId: string; vendorId?: string; files: PickedFile[] }
    >({
      query: ({ requirementId, vendorId, files }) => {
        const formData = new FormData();
        formData.append('requirementId', requirementId);
        if (vendorId) {
          formData.append('vendorId', vendorId);
        }
        appendPickedFiles(formData, files);
        return { url: `${QUOTATIONS_URL}/attachments`, method: 'POST', data: formData, headers: MULTIPART_HEADERS };
      },
      transformResponse: (response: ApiSuccessResponse<QuotationAttachment>) => response.data,
      invalidatesTags: [{ type: 'Quotations', id: 'LIST' }],
    }),

    /**
     * Manual Entry's own upload step — same endpoint as
     * `uploadQuotationAttachment`, just with `sourceMode: 'MANUAL'` so the
     * backend never runs AI extraction against it (`AttachmentService.upload`).
     * A separate mutation (not an optional param on the AI one) so the
     * "Upload Quotation (AI)" flow can never accidentally omit/flip it.
     */
    uploadManualQuotationAttachment: builder.mutation<QuotationAttachment, UploadManualAttachmentRequest>({
      query: ({ requirementId, vendorId, files }) => {
        const formData = new FormData();
        formData.append('requirementId', requirementId);
        if (vendorId) {
          formData.append('vendorId', vendorId);
        }
        formData.append('sourceMode', 'MANUAL');
        appendPickedFiles(formData, files);
        return { url: `${QUOTATIONS_URL}/attachments`, method: 'POST', data: formData, headers: MULTIPART_HEADERS };
      },
      transformResponse: (response: ApiSuccessResponse<QuotationAttachment>) => response.data,
    }),

    getQuotationAttachment: builder.query<QuotationAttachment, string>({
      query: (attachmentId) => ({ url: `${QUOTATIONS_URL}/attachments/${attachmentId}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<QuotationAttachment>) => response.data,
      providesTags: (_result, _error, attachmentId) => [{ type: 'Quotations', id: attachmentId }],
    }),

    addQuotationAttachmentFiles: builder.mutation<
      QuotationAttachment,
      { attachmentId: string; files: PickedFile[] }
    >({
      query: ({ attachmentId, files }) => {
        const formData = new FormData();
        appendPickedFiles(formData, files);
        return {
          url: `${QUOTATIONS_URL}/attachments/${attachmentId}/files`,
          method: 'POST',
          data: formData,
          headers: MULTIPART_HEADERS,
        };
      },
      transformResponse: (response: ApiSuccessResponse<QuotationAttachment>) => response.data,
      invalidatesTags: (_result, _error, { attachmentId }) => [{ type: 'Quotations', id: attachmentId }],
    }),

    deleteQuotationAttachmentFile: builder.mutation<
      QuotationAttachment,
      { attachmentId: string; fileId: string }
    >({
      query: ({ attachmentId, fileId }) => ({
        url: `${QUOTATIONS_URL}/attachments/${attachmentId}/files/${fileId}`,
        method: 'DELETE',
      }),
      transformResponse: (response: ApiSuccessResponse<QuotationAttachment>) => response.data,
      invalidatesTags: (_result, _error, { attachmentId }) => [{ type: 'Quotations', id: attachmentId }],
    }),

    reextractQuotationAttachment: builder.mutation<QuotationAttachment, string>({
      query: (attachmentId) => ({
        url: `${QUOTATIONS_URL}/attachments/${attachmentId}/reextract`,
        method: 'POST',
      }),
      transformResponse: (response: ApiSuccessResponse<QuotationAttachment>) => response.data,
      invalidatesTags: (_result, _error, attachmentId) => [{ type: 'Quotations', id: attachmentId }],
    }),

    saveQuotationFromAttachment: builder.mutation<
      Quotation,
      { attachmentId: string; data: QuotationFieldsInput }
    >({
      query: ({ attachmentId, data }) => ({
        url: `${QUOTATIONS_URL}/attachments/${attachmentId}/save`,
        method: 'POST',
        data,
      }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: (_result, _error, { attachmentId }) => [
        { type: 'Quotations', id: attachmentId },
        { type: 'Quotations', id: 'LIST' },
      ],
    }),

    // ---- Manual entry -------------------------------------------------------

    createManualQuotation: builder.mutation<Quotation, CreateManualQuotationRequest>({
      query: (data) => ({ url: `${QUOTATIONS_URL}/manual`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: [{ type: 'Quotations', id: 'LIST' }],
    }),

    // ---- List / detail ------------------------------------------------------

    getQuotations: builder.query<QuotationListResult, QuotationListParams | void>({
      query: (params) => ({ url: QUOTATIONS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<QuotationListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'Quotations' as const, id })),
              { type: 'Quotations' as const, id: 'LIST' },
            ]
          : [{ type: 'Quotations' as const, id: 'LIST' }],
    }),

    // `useLazyGetQuotationByIdQuery` (auto-generated, exported below) backs
    // the Director Requirement Review screen's "View PDF" action — a
    // one-tap fetch-then-open rather than a full navigation to Quotation
    // Details, since the list endpoint alone doesn't carry attachment ids.
    getQuotationById: builder.query<Quotation, string>({
      query: (id) => ({ url: `${QUOTATIONS_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Quotations', id }],
    }),

    /** "Later, from Quotation Details, allow editing and completing the remaining optional information if needed." Only Draft quotations can be edited — the backend enforces this. */
    updateQuotation: builder.mutation<Quotation, { id: string; data: UpdateQuotationRequest }>({
      query: ({ id, data }) => ({ url: `${QUOTATIONS_URL}/${id}`, method: 'PATCH', data }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Quotations', id },
        { type: 'Quotations', id: 'LIST' },
      ],
    }),

    // ---- Approve / reject -----------------------------------------------

    approveQuotation: builder.mutation<Quotation, string>({
      query: (id) => ({ url: `${QUOTATIONS_URL}/${id}/approve`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'Quotations', id },
        { type: 'Quotations', id: 'LIST' },
      ],
    }),

    rejectQuotation: builder.mutation<Quotation, { id: string; data: RejectQuotationRequest }>({
      query: ({ id, data }) => ({ url: `${QUOTATIONS_URL}/${id}/reject`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Quotations', id },
        { type: 'Quotations', id: 'LIST' },
      ],
    }),

    getQuotationActivity: builder.query<ActivityLogEntry[], string>({
      query: (id) => ({ url: `${QUOTATIONS_URL}/${id}/activity`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<ActivityLogEntry[]>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Quotations', id: `activity-${id}` }],
    }),

    // ---- Submit to Director -------------------------------------------------

    /** "Submit all quotations to the Director." Bulk Draft -> Submitted for every draft quotation under a requirement — Department User only, the requester of the requirement. Invalidates the list tag since it affects however many quotations were Draft, not one known id. */
    submitQuotationsToDirector: builder.mutation<SubmitQuotationsResult, string>({
      query: (requirementId) => ({
        url: `${QUOTATIONS_URL}/requirements/${requirementId}/submit`,
        method: 'POST',
      }),
      transformResponse: (response: ApiSuccessResponse<SubmitQuotationsResult>) => response.data,
      invalidatesTags: [{ type: 'Quotations', id: 'LIST' }],
    }),

    // ---- Select / Finalize / vendor linking / portal link -----------------

    /**
     * "Allow one quotation to be marked as Selected." Invalidates `LIST` too
     * since selecting one demotes any previously-Selected sibling quotation
     * for the same requirement back to Draft. Also invalidates `Dashboard`/
     * `Director` PENDING_LIST — selecting changes which requirement/
     * quotation shows up in the Director Dashboard's pending queues, same
     * reasoning `finalizeQuotation` below already had for its own status
     * changes (this mutation was previously missing them entirely).
     */
    selectQuotation: builder.mutation<Quotation, string>({
      query: (id) => ({ url: `${QUOTATIONS_URL}/${id}/select`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'Quotations', id },
        { type: 'Quotations', id: 'LIST' },
        { type: 'Dashboard' },
        { type: 'Director', id: 'PENDING_LIST' },
      ],
    }),

    /**
     * Two-director approval gate — a call here may only record *one*
     * director's sign-off (status moves to PENDING_DIRECTOR_APPROVAL, not
     * FINALIZED, until every required approver has acted; see
     * `QuotationsService.finalize`). Either way the acting director's own
     * dashboard/pending queues/notifications must reflect it immediately —
     * `Director` PENDING_LIST was previously missing here, so the Director
     * Dashboard's own pending list only ever caught up on a later
     * navigation-triggered refetch, not right after tapping Approve/Finalize.
     */
    finalizeQuotation: builder.mutation<Quotation, string>({
      query: (id) => ({ url: `${QUOTATIONS_URL}/${id}/finalize`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'Quotations', id },
        { type: 'Quotations', id: 'LIST' },
        { type: 'Notifications', id: 'LIST' },
        { type: 'Dashboard' },
        { type: 'Director', id: 'PENDING_LIST' },
      ],
    }),

    linkVendorToQuotation: builder.mutation<Quotation, { id: string; data: LinkVendorRequest }>({
      query: ({ id, data }) => ({ url: `${QUOTATIONS_URL}/${id}/link-vendor`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<Quotation>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Quotations', id },
        { type: 'Quotations', id: 'LIST' },
      ],
    }),

    generateQuotationPortalLink: builder.mutation<PortalLinkResult, { id: string; data: GenerateVendorLinkRequest }>({
      query: ({ id, data }) => ({ url: `${QUOTATIONS_URL}/${id}/vendor-link`, method: 'POST', data }),
      transformResponse: (response: ApiSuccessResponse<PortalLinkResult>) => response.data,
    }),

    // ---- Comparison ----------------------------------------------------

    getQuotationComparison: builder.query<Comparison, string | ComparisonQueryParams>({
      query: (arg) => {
        const { requirementId, ...params } = typeof arg === 'string' ? { requirementId: arg } : arg;
        return { url: `${QUOTATIONS_URL}/comparison/${requirementId}`, method: 'GET', params };
      },
      transformResponse: (response: ApiSuccessResponse<Comparison>) => response.data,
      providesTags: (_result, _error, arg) => [
        { type: 'Quotations', id: `comparison-${typeof arg === 'string' ? arg : arg.requirementId}` },
      ],
    }),

    exportQuotationComparison: builder.query<string, ComparisonQueryParams>({
      query: ({ requirementId, ...params }) => ({
        url: `${QUOTATIONS_URL}/comparison/${requirementId}/export`,
        method: 'GET',
        params,
        responseType: 'text',
      }),
      transformResponse: (response: string) => response,
    }),

    // ---- Requirement / vendor pickers ----------------------------------
    //
    // Deliberately separate from `modules/requirements`/`modules/vendors`'
    // own (still mock-backed) endpoints — see `quotations.types.ts`'s note
    // on `RequirementOption`/`VendorOption`.

    getRequirementOptions: builder.query<PaginatedResult<RequirementOption>, string | void>({
      query: (search) => ({ url: REQUIREMENTS_URL, method: 'GET', params: { limit: 50, search: search || undefined } }),
      transformResponse: (response: ApiSuccessResponse<PaginatedResult<RequirementOption>>) => response.data,
      providesTags: [{ type: 'Requirements', id: 'PICKER_LIST' }],
    }),

    getRequirementDetail: builder.query<RequirementDetail, string>({
      query: (requirementId) => ({ url: `${REQUIREMENTS_URL}/${requirementId}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<RequirementDetail>) => response.data,
      providesTags: (_result, _error, requirementId) => [{ type: 'Requirements', id: requirementId }],
    }),

    getVendorOptions: builder.query<PaginatedResult<VendorOption>, string | void>({
      query: (search) => ({ url: VENDORS_URL, method: 'GET', params: { limit: 50, search: search || undefined } }),
      transformResponse: (response: ApiSuccessResponse<PaginatedResult<VendorOption>>) => response.data,
      providesTags: [{ type: 'Vendors', id: 'PICKER_LIST' }],
    }),
  }),
});

export const {
  useUploadQuotationAttachmentMutation,
  useUploadManualQuotationAttachmentMutation,
  useGetQuotationAttachmentQuery,
  useAddQuotationAttachmentFilesMutation,
  useDeleteQuotationAttachmentFileMutation,
  useReextractQuotationAttachmentMutation,
  useSaveQuotationFromAttachmentMutation,
  useCreateManualQuotationMutation,
  useGetQuotationsQuery,
  useGetQuotationByIdQuery,
  useLazyGetQuotationByIdQuery,
  useUpdateQuotationMutation,
  useApproveQuotationMutation,
  useRejectQuotationMutation,
  useGetQuotationActivityQuery,
  useSubmitQuotationsToDirectorMutation,
  useSelectQuotationMutation,
  useFinalizeQuotationMutation,
  useLinkVendorToQuotationMutation,
  useGenerateQuotationPortalLinkMutation,
  useGetQuotationComparisonQuery,
  useLazyExportQuotationComparisonQuery,
  useGetRequirementOptionsQuery,
  useGetRequirementDetailQuery,
  useGetVendorOptionsQuery,
} = quotationsApi;
