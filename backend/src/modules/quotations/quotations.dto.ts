import type { PaginationMeta } from '@shared/helpers';
import { getConfidenceTier, type ConfidenceTier } from './quotations.constants';
import type { AiExtractionStatus, AttachmentSourceMode } from './quotation-attachment.model';
import type { ExtractedField, ExtractedQuotationData, ExtractedQuotationItem } from '@shared/ai';
import type { QuotationStatus } from './quotations.model';

/**
 * Quotations module — Data Transfer Objects.
 *
 * Response payload shapes only — request shapes come from
 * `quotations.validation.ts`'s zod-inferred types, same convention as
 * every other module.
 */

// ---- Shared refs -----------------------------------------------------

export interface RequirementRefDto {
  id: string;
  requirementNumber: string;
  title: string;
}

export interface VendorRefDto {
  id: string;
  companyName: string;
  email: string;
}

// ---- AI extraction ------------------------------------------------------

export interface ExtractedFieldDto<T = string> {
  value: T;
  confidence: number;
  tier: ConfidenceTier;
}

export function toExtractedFieldDto<T extends string | number>(
  field: ExtractedField<T>,
): ExtractedFieldDto<T> {
  return { value: field.value, confidence: field.confidence, tier: getConfidenceTier(field.confidence) };
}

export interface ExtractedQuotationItemDto {
  itemName: ExtractedFieldDto;
  specification: ExtractedFieldDto;
  quantity: ExtractedFieldDto<number>;
  unit: ExtractedFieldDto;
  unitPrice: ExtractedFieldDto<number>;
  discount: ExtractedFieldDto<number>;
  gst: ExtractedFieldDto<number>;
  subtotal: ExtractedFieldDto<number>;
}

export interface ExtractedQuotationDataDto {
  quotationNumber: ExtractedFieldDto;
  quotationDate: ExtractedFieldDto;
  vendorName: ExtractedFieldDto;
  ownerName: ExtractedFieldDto;
  vendorAddress: ExtractedFieldDto;
  gstNumber: ExtractedFieldDto;
  panNumber: ExtractedFieldDto;
  contactPerson: ExtractedFieldDto;
  phone: ExtractedFieldDto;
  email: ExtractedFieldDto;
  currency: ExtractedFieldDto;
  items: ExtractedQuotationItemDto[];
  grandTotal: ExtractedFieldDto<number>;
  deliveryTime: ExtractedFieldDto;
  paymentTerms: ExtractedFieldDto;
  warranty: ExtractedFieldDto;
  remarks: ExtractedFieldDto;
}

function toExtractedItemDto(item: ExtractedQuotationItem): ExtractedQuotationItemDto {
  return {
    itemName: toExtractedFieldDto(item.itemName),
    specification: toExtractedFieldDto(item.specification),
    quantity: toExtractedFieldDto(item.quantity),
    unit: toExtractedFieldDto(item.unit),
    unitPrice: toExtractedFieldDto(item.unitPrice),
    discount: toExtractedFieldDto(item.discount),
    gst: toExtractedFieldDto(item.gst),
    subtotal: toExtractedFieldDto(item.subtotal),
  };
}

export function toExtractedQuotationDataDto(data: ExtractedQuotationData): ExtractedQuotationDataDto {
  return {
    quotationNumber: toExtractedFieldDto(data.quotationNumber),
    quotationDate: toExtractedFieldDto(data.quotationDate),
    vendorName: toExtractedFieldDto(data.vendorName),
    ownerName: toExtractedFieldDto(data.ownerName),
    vendorAddress: toExtractedFieldDto(data.vendorAddress),
    gstNumber: toExtractedFieldDto(data.gstNumber),
    panNumber: toExtractedFieldDto(data.panNumber),
    contactPerson: toExtractedFieldDto(data.contactPerson),
    phone: toExtractedFieldDto(data.phone),
    email: toExtractedFieldDto(data.email),
    currency: toExtractedFieldDto(data.currency),
    items: data.items.map(toExtractedItemDto),
    grandTotal: toExtractedFieldDto(data.grandTotal),
    deliveryTime: toExtractedFieldDto(data.deliveryTime),
    paymentTerms: toExtractedFieldDto(data.paymentTerms),
    warranty: toExtractedFieldDto(data.warranty),
    remarks: toExtractedFieldDto(data.remarks),
  };
}

// ---- Attachments ----------------------------------------------------

export interface QuotationAttachmentFileDto {
  id: string;
  originalName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface QuotationAttachmentResponseDto {
  id: string;
  requirement: RequirementRefDto;
  vendor: VendorRefDto | null;
  quotation: string | null;
  files: QuotationAttachmentFileDto[];
  sourceMode: AttachmentSourceMode;
  aiExtractionStatus: AiExtractionStatus;
  aiProvider: string | null;
  aiOverallConfidence: number | null;
  extractedData: ExtractedQuotationDataDto | null;
  aiFailureReason: string | null;
  editedFields: string[];
  createdAt: Date;
}

// ---- Quotations -------------------------------------------------------

export interface ApprovalActionDto {
  status: string;
  user: string | null;
  remarks: string | null;
  actionedAt: Date | null;
}

export interface QuotationApprovalsDto {
  director1: ApprovalActionDto;
  director2: ApprovalActionDto;
  ceo: ApprovalActionDto;
}

/**
 * One row of the "Approval Progress" the multi-director sign-off UI shows —
 * merges *who* is assigned (`approvalMatrixSnapshot`, known from the moment
 * the quotation is submitted) with *their decision so far* (`approvals`).
 * `required: false` rows (e.g. no `ceo` configured for this tier) are still
 * included so the UI can render "not required for this approval" rather
 * than silently omitting the row.
 */
export interface ApprovalProgressEntryDto {
  role: 'director1' | 'director2' | 'ceo';
  required: boolean;
  approver: { id: string; name: string } | null;
  status: string;
  actionedAt: Date | null;
  remarks: string | null;
}

export interface QuotationItemResponseDto {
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

export interface QuotationSummaryDto {
  id: string;
  requirement: RequirementRefDto;
  /** Optional — "Vendor mapping is optional during quotation entry." Use `companyName` for display; it's always present regardless of whether a Vendor Master record is linked. */
  vendor: VendorRefDto | null;
  companyName: string;
  quotationReferenceNumber: string | null;
  totalAmount: number;
  currency: string;
  status: QuotationStatus;
  deliveryTimelineDays: number | null;
  sourceMode: AttachmentSourceMode;
  /** Count of `QuotationAttachment` documents linked to this quotation — powers the card's "N attachments" indicator without the list view needing to fetch every attachment's files. */
  attachmentCount: number;
  createdAt: Date;
}

/** One file within one of a quotation's linked `QuotationAttachment`s — flattened across every attachment so the detail screen can list/download every file without knowing attachment boundaries exist. */
export interface QuotationAttachmentSummaryFileDto {
  attachmentId: string;
  fileId: string;
  originalName: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface QuotationResponseDto extends QuotationSummaryDto {
  ownerName: string | null;
  gstNumber: string | null;
  panNumber: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  /** Set only when no Vendor is linked yet and an existing Vendor Master record matches on company name/GST/email/phone — "Existing Vendor Found," surfaced for a one-click `linkVendor` action. */
  possibleVendorMatch: VendorRefDto | null;
  quotationDate: Date | null;
  validUntil: Date | null;
  paymentTerms: string | null;
  warranty: string | null;
  quotationRemarks: string | null;
  items: QuotationItemResponseDto[];
  /** Every original document stored against this quotation — both flows converge here identically, whether the source was an AI-reviewed upload (`sourceAttachment`) or a Manual Entry upload (linked via `attachmentId` at save time), see `QuotationsService.createQuotationAndItems`. */
  attachments: QuotationAttachmentSummaryFileDto[];
  approvals: QuotationApprovalsDto;
  approvalProgress: ApprovalProgressEntryDto[];
  pendingApproverIds: string[];
  updatedAt: Date;
}

export interface QuotationListResponseDto {
  items: QuotationSummaryDto[];
  meta: PaginationMeta;
}

export interface PortalLinkResponseDto {
  portalUrl: string;
  tokenExpiresAt: Date;
}

/** `POST /quotations/requirements/:requirementId/submit` — bulk Draft → Submitted result, "Submit all quotations to the Director." */
export interface SubmitQuotationsResponseDto {
  submittedCount: number;
}

/** One human-readable timeline entry ("Rahul Sharma finalized this quotation") — see `ActivityLog`'s own doc comment; `description` is pre-rendered at write time so entries never break if the actor's name changes later. */
export interface ActivityLogEntryDto {
  id: string;
  description: string;
  createdAt: Date;
}

// ---- Comparison -------------------------------------------------------

export interface ComparisonRowDto {
  quotationId: string;
  vendor: VendorRefDto;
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

export interface ComparisonResponseDto {
  requirement: RequirementRefDto;
  rows: ComparisonRowDto[];
  recommendedQuotationId: string | null;
  comparedAt: Date;
}
