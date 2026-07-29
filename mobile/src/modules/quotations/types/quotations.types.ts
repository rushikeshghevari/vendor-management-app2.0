/**
 * Quotations module — domain types.
 *
 * Mirrors the backend's response shapes exactly (see
 * `backend/src/modules/quotations/quotations.dto.ts`) — the backend
 * already responds in this app's normalized shape (`id`, not a raw
 * Mongoose `_id`), so there's no `Raw*`/`normalize*` bridging step needed
 * here, same as `modules/departments/types/departments.types.ts`.
 */

export type QuotationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'NOT_SELECTED'
  | 'SELECTED'
  | 'PENDING_DIRECTOR_APPROVAL'
  | 'PENDING_CEO_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CONVERTED_TO_PO'
  | 'CANCELLED'
  | 'FINALIZED';

export type AttachmentSourceMode = 'AI' | 'MANUAL';

export type AiExtractionStatus = 'NOT_STARTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';

export type ConfidenceTier = 'AUTO_ACCEPT' | 'REVIEW' | 'MANUAL_REQUIRED';

export interface RequirementRef {
  id: string;
  requirementNumber: string;
  title: string;
}

export interface VendorRef {
  id: string;
  companyName: string;
  email: string;
}

// ---- AI extraction ------------------------------------------------------

export interface ExtractedField<T = string> {
  value: T;
  confidence: number;
  tier: ConfidenceTier;
}

export interface ExtractedQuotationItem {
  itemName: ExtractedField;
  specification: ExtractedField;
  quantity: ExtractedField<number>;
  unit: ExtractedField;
  unitPrice: ExtractedField<number>;
  discount: ExtractedField<number>;
  gst: ExtractedField<number>;
  subtotal: ExtractedField<number>;
}

export interface ExtractedQuotationData {
  quotationNumber: ExtractedField;
  quotationDate: ExtractedField;
  vendorName: ExtractedField;
  ownerName: ExtractedField;
  vendorAddress: ExtractedField;
  gstNumber: ExtractedField;
  panNumber: ExtractedField;
  contactPerson: ExtractedField;
  phone: ExtractedField;
  email: ExtractedField;
  currency: ExtractedField;
  items: ExtractedQuotationItem[];
  grandTotal: ExtractedField<number>;
  deliveryTime: ExtractedField;
  paymentTerms: ExtractedField;
  warranty: ExtractedField;
  remarks: ExtractedField;
}

// ---- Attachments ----------------------------------------------------

export interface QuotationAttachmentFile {
  id: string;
  originalName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface QuotationAttachment {
  id: string;
  requirement: RequirementRef;
  /** Optional — quotation creation must start immediately, with no Vendor picked first. */
  vendor: VendorRef | null;
  quotation: string | null;
  files: QuotationAttachmentFile[];
  sourceMode: AttachmentSourceMode;
  aiExtractionStatus: AiExtractionStatus;
  aiProvider: string | null;
  aiOverallConfidence: number | null;
  extractedData: ExtractedQuotationData | null;
  aiFailureReason: string | null;
  editedFields: string[];
  createdAt: string;
}

/** One file within one of a saved quotation's linked attachments — flattened the same way the backend's `QuotationAttachmentSummaryFileDto` is, so the detail screen can list/download every file without caring which attachment it came from. */
export interface QuotationAttachmentSummaryFile {
  attachmentId: string;
  fileId: string;
  originalName: string;
  mimeType: string;
  fileSizeBytes: number;
}

/** A file picked on-device (from `expo-document-picker`), not yet uploaded. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

// ---- Quotations -------------------------------------------------------

export interface ApprovalAction {
  status: string;
  user: string | null;
  remarks: string | null;
  actionedAt: string | null;
}

/**
 * One "Approval Progress" row — merges *who* is assigned to a matrix role
 * with *their decision so far*. `required: false` means this tier didn't
 * name anyone for that role (e.g. no CEO tier); still rendered so the UI
 * can show "not required" rather than silently omitting the row.
 */
export interface ApprovalProgressEntry {
  role: 'director1' | 'director2' | 'ceo';
  required: boolean;
  approver: { id: string; name: string } | null;
  status: string;
  actionedAt: string | null;
  remarks: string | null;
}

export interface QuotationApprovals {
  director1: ApprovalAction;
  director2: ApprovalAction;
  ceo: ApprovalAction;
}

export interface QuotationItem {
  id: string;
  requirementItem: string;
  itemName: string;
  specification: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  taxAmount: number;
  totalPrice: number;
  deliveryDays: number | null;
}

export interface QuotationSummary {
  id: string;
  requirement: RequirementRef;
  /** Optional — "Vendor mapping is optional during quotation entry." Use `companyName` for display; it's always present regardless of whether a Vendor Master record is linked. */
  vendor: VendorRef | null;
  companyName: string;
  quotationReferenceNumber: string | null;
  totalAmount: number;
  currency: string;
  status: QuotationStatus;
  deliveryTimelineDays: number | null;
  sourceMode: AttachmentSourceMode;
  /** Count of documents linked to this quotation — powers the card's attachment indicator. */
  attachmentCount: number;
  createdAt: string;
}

export interface Quotation extends QuotationSummary {
  ownerName: string | null;
  gstNumber: string | null;
  panNumber: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  /** Set only when no Vendor is linked yet and an existing Vendor Master record matches on company name/GST/email/phone — "Existing Vendor Found." */
  possibleVendorMatch: VendorRef | null;
  quotationDate: string | null;
  validUntil: string | null;
  paymentTerms: string | null;
  warranty: string | null;
  quotationRemarks: string | null;
  items: QuotationItem[];
  /** Every original document stored against this quotation, from either flow — see `QuotationAttachmentSummaryFile`. */
  attachments: QuotationAttachmentSummaryFile[];
  approvals: QuotationApprovals;
  approvalProgress: ApprovalProgressEntry[];
  pendingApproverIds: string[];
  updatedAt: string;
}

export interface QuotationListParams {
  page?: number;
  limit?: number;
  requirement?: string;
  vendor?: string;
  status?: QuotationStatus;
}

export interface QuotationListResult {
  items: QuotationSummary[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

// ---- Requests -----------------------------------------------------------

export interface QuotationItemInput {
  requirementItem: string;
  itemName: string;
  specification?: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent?: number;
  taxRate?: number;
  deliveryDays?: number | null;
}

/** Company info as entered/extracted directly on the quotation — kept even when no Vendor Master record exists yet ("the quotation must never depend on Vendor Master for creation"). */
export interface CompanyFieldsInput {
  companyName?: string;
  ownerName?: string | null;
  gstNumber?: string | null;
  panNumber?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}

/** Shared by both "save the reviewed AI extraction" and "pure manual entry" — see `saveQuotationFromAttachmentSchema`/`createManualQuotationSchema` on the backend, which this mirrors. */
export interface QuotationFieldsInput extends CompanyFieldsInput {
  quotationReferenceNumber?: string | null;
  quotationDate?: string | null;
  currency?: string;
  /** Only sent by `QuotationForm`'s edit mode (no `extractedData`) when `items` is empty — the AI-review save path always has real, priced `items` and never needs this. */
  totalAmount?: number;
  validUntil?: string | null;
  deliveryTimelineDays?: number | null;
  paymentTerms?: string | null;
  warranty?: string | null;
  quotationRemarks?: string | null;
  items: QuotationItemInput[];
  /** Dot-paths of fields the user changed vs. the AI's own extraction — `[]` for pure manual entry. */
  editedFields?: string[];
}

/**
 * `POST /quotations/manual` — the minimal Manual Entry workflow: Company
 * Name, Total Quotation Amount, and the uploaded document are the only
 * three required inputs, "nothing else should be required." Every other
 * field (owner name, GST, contact, quotation number/date, currency,
 * delivery, warranty, payment terms, remarks, items) is left blank at
 * creation and completed later via `UpdateQuotationRequest`, from the
 * quotation's own detail screen.
 */
export interface CreateManualQuotationRequest {
  requirementId: string;
  /** Required. */
  companyName: string;
  /** Required — "Total Quotation Amount (Price)," entered directly rather than derived from (optional) line items. */
  totalAmount: number;
  /** Required — a `MANUAL`-mode attachment already uploaded via `UploadManualAttachmentRequest` for this same requirement. */
  attachmentId: string;
  /** Optional — "DO NOT require selecting an existing Vendor before creating a quotation." */
  vendorId?: string;
}

/** `PATCH /quotations/:id` — "Later, from Quotation Details, allow editing and completing the remaining optional information if needed." Every field is optional; only what's actually sent gets changed. `items`, when sent, REPLACES the quotation's current item set entirely and becomes the authoritative source for `totalAmount` (a directly-sent `totalAmount` is only applied when `items` isn't also sent). */
export interface UpdateQuotationRequest extends CompanyFieldsInput {
  quotationReferenceNumber?: string | null;
  quotationDate?: string | null;
  currency?: string;
  totalAmount?: number;
  validUntil?: string | null;
  deliveryTimelineDays?: number | null;
  paymentTerms?: string | null;
  warranty?: string | null;
  quotationRemarks?: string | null;
  items?: QuotationItemInput[];
}

export interface UploadManualAttachmentRequest {
  requirementId: string;
  vendorId?: string;
  files: PickedFile[];
}

export interface RejectQuotationRequest {
  remarks: string;
}

export interface LinkVendorRequest {
  vendorId: string;
}

export interface PortalLinkResult {
  portalUrl: string;
  tokenExpiresAt: string;
}

export interface GenerateVendorLinkRequest {
  type: 'ONBOARDING' | 'UPDATE';
  vendorId?: string;
}

/** One human-readable timeline entry ("Rahul Sharma finalized this quotation") for the quotation detail screen's Activity Timeline. */
export interface ActivityLogEntry {
  id: string;
  description: string;
  createdAt: string;
}

/** `POST /quotations/requirements/:requirementId/submit` — "Submit all quotations to the Director." Bulk Draft -> Submitted for every draft quotation under a requirement. */
export interface SubmitQuotationsResult {
  submittedCount: number;
}

// ---- Requirement / vendor pickers ----------------------------------------
//
// Deliberately separate from `modules/requirements`/`modules/vendors`'
// own types — those modules' own list screens are still mock-backed (see
// their own `services/*.api.ts`) with a richer, UI-specific `Requirement`
// shape (department/requestedBy/amount/priority) this module has no
// business changing. These mirror the *real* but intentionally minimal
// `GET /requirements`/`GET /requirements/:id`/`GET /vendors` endpoints
// added specifically to give the upload/manual-entry screens below a
// picker to call instead of demanding a raw ObjectId typed in by hand —
// see `backend/src/modules/requirements/requirements.dto.ts`'s own note.

export interface RequirementOption {
  id: string;
  requirementNumber: string;
  title: string;
  status: string;
  createdAt: string;
}

export interface RequirementItemOption {
  id: string;
  itemName: string;
  quantity: number;
  unit: string;
}

export interface RequirementDetail extends RequirementOption {
  description: string | null;
  items: RequirementItemOption[];
}

export interface VendorOption {
  id: string;
  vendorCode: string;
  companyName: string;
  email: string;
  status: string;
}

// ---- Comparison -------------------------------------------------------

export interface ComparisonRow {
  quotationId: string;
  vendor: VendorRef;
  totalAmount: number;
  currency: string;
  deliveryTimelineDays: number | null;
  warranty: string | null;
  paymentTerms: string | null;
  averageGstRate: number | null;
  averageDiscountPercent: number | null;
  isLowestPrice: boolean;
  isBestDelivery: boolean;
  isBestWarranty: boolean;
}

export interface Comparison {
  requirement: RequirementRef;
  rows: ComparisonRow[];
  recommendedQuotationId: string | null;
  comparedAt: string;
}

export type ComparisonSortField = 'totalAmount' | 'deliveryTimelineDays' | 'companyName';

export interface ComparisonQueryParams {
  requirementId: string;
  sortBy?: ComparisonSortField;
  sortOrder?: 'asc' | 'desc';
  search?: string;
  minPrice?: number;
  maxPrice?: number;
}
