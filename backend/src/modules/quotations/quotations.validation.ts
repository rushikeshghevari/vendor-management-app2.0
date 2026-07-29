import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { AttachmentSourceMode } from './quotation-attachment.model';
import { QuotationStatus } from './quotations.model';

/**
 * Quotations module — request validation schemas.
 */

export const uploadAttachmentSchema = z.object({
  requirementId: objectIdSchema,
  /** Optional — quotation creation must start immediately from the Requirement alone; a Vendor is never required to upload a document. */
  vendorId: objectIdSchema.nullable().optional(),
  /** Defaults to `AI` — the existing "Upload Quotation (AI)" flow never sends this and is unaffected. Manual Entry's own upload step sends `MANUAL` explicitly so `AttachmentService.upload` never runs extraction against it. */
  sourceMode: z.enum(AttachmentSourceMode).default(AttachmentSourceMode.Ai),
});

export const attachmentIdParamSchema = z.object({
  attachmentId: objectIdSchema,
});

export const attachmentFileParamSchema = z.object({
  attachmentId: objectIdSchema,
  fileId: objectIdSchema,
});

export const quotationIdParamSchema = z.object({
  id: objectIdSchema,
});

export const requirementIdParamSchema = z.object({
  requirementId: objectIdSchema,
});

export const COMPARISON_SORTABLE_FIELDS = ['totalAmount', 'deliveryTimelineDays', 'companyName'] as const;

export const comparisonQuerySchema = z.object({
  sortBy: z.enum(COMPARISON_SORTABLE_FIELDS).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
  /** Substring match against the vendor's company name — "Filtering" from the feature brief. */
  search: z.string().trim().min(1).optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
});

const quotationItemInputSchema = z.object({
  requirementItem: objectIdSchema,
  itemName: z.string().trim().min(1, 'itemName is required').max(200),
  specification: z.string().trim().max(1000).nullable().optional(),
  quantity: z.coerce.number().positive('quantity must be greater than 0'),
  unit: z.string().trim().min(1, 'unit is required'),
  unitPrice: z.coerce.number().nonnegative(),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  deliveryDays: z.coerce.number().int().nonnegative().nullable().optional(),
});

/** Company info as entered/extracted directly on the quotation — kept even when no Vendor Master record exists yet ("the quotation must never depend on Vendor Master for creation"). */
const companyFieldsSchema = z.object({
  companyName: z.string().trim().max(200).optional(),
  ownerName: z.string().trim().max(200).nullable().optional(),
  gstNumber: z.string().trim().max(20).nullable().optional(),
  panNumber: z.string().trim().max(20).nullable().optional(),
  contactPerson: z.string().trim().max(200).nullable().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  email: z.string().trim().max(200).nullable().optional(),
  address: z.string().trim().max(1000).nullable().optional(),
});

/** Shared by both "save the reviewed AI extraction" and "pure manual entry" — the two paths converge on the same final shape once the user is done editing, per "System must continue working without AI." */
const quotationFieldsSchema = companyFieldsSchema.extend({
  quotationReferenceNumber: z.string().trim().max(100).nullable().optional(),
  quotationDate: z.coerce.date().nullable().optional(),
  currency: z.string().trim().min(1).max(10).default('INR'),
  validUntil: z.coerce.date().nullable().optional(),
  deliveryTimelineDays: z.coerce.number().int().nonnegative().nullable().optional(),
  paymentTerms: z.string().trim().max(500).nullable().optional(),
  warranty: z.string().trim().max(500).nullable().optional(),
  quotationRemarks: z.string().trim().max(2000).nullable().optional(),
  items: z.array(quotationItemInputSchema).min(1, 'At least one item is required'),
  /** Dot-paths of fields the user changed vs. the AI's own extraction — `[]` for pure manual entry, where nothing was "edited" because AI never produced a first draft. */
  editedFields: z.array(z.string()).default([]),
});

/** `POST /quotations/attachments/:attachmentId/save` — finalizes a reviewed (AI-assisted or manually corrected) attachment into a real `Quotation`. Company Name is still required — AI extracts it automatically, but the review screen lets the user fill it in if extraction missed it. */
export const saveQuotationFromAttachmentSchema = quotationFieldsSchema.refine((v) => Boolean(v.companyName?.trim()), {
  message: 'Company name is required',
  path: ['companyName'],
});

/**
 * `POST /quotations/manual` — the minimal Manual Entry workflow: Company
 * Name, Total Quotation Amount, and the uploaded document are the only
 * three required inputs, "nothing else should be required." No AI
 * extraction runs against the attachment (see `AttachmentService.upload`'s
 * `sourceMode` gate); `attachmentId` must reference a `MANUAL`-mode
 * attachment already uploaded for this same requirement. `vendorId` is
 * optional — "DO NOT require selecting an existing Vendor before creating
 * a quotation." Items and every other quotation/company field (owner name,
 * GST, contact, quotation number/date, currency, delivery, warranty,
 * payment terms, remarks) are left blank at creation and completed later
 * via `PATCH /quotations/:id` from the quotation's own detail screen, "if
 * needed."
 */
export const createManualQuotationSchema = quotationFieldsSchema
  .extend({
    requirementId: objectIdSchema,
    vendorId: objectIdSchema.nullable().optional(),
    /** Required — "Upload Quotation Document (Required)." */
    attachmentId: objectIdSchema,
    /** Required — "Total Quotation Amount (Price)." Entered directly rather than derived from `items`, which stay optional in the minimal Manual Entry workflow (an empty item list would otherwise always compute to 0). */
    totalAmount: z.coerce.number().positive('Total quotation amount is required'),
    items: z.array(quotationItemInputSchema).default([]),
  })
  .refine((v) => Boolean(v.companyName?.trim()), { message: 'Company name is required', path: ['companyName'] });

/** `POST /quotations/:id/link-vendor` — links (or re-links) a Vendor Master record onto an already-created quotation, at any point after creation. */
export const linkVendorSchema = z.object({
  vendorId: objectIdSchema,
});

/** A link is issued only after Accounts has completed the exact-match check. */
export const generateVendorLinkSchema = z.object({
  type: z.enum(['ONBOARDING', 'UPDATE']).optional().default('ONBOARDING'),
  vendorId: objectIdSchema.optional(),
}).default({ type: 'ONBOARDING' });

/**
 * `PATCH /quotations/:id` — "Later, from Quotation Details, allow editing
 * and completing the remaining optional information if needed." Every
 * field is optional; only what's actually sent is changed (see
 * `QuotationsService.update`). Restricted to Draft quotations by the
 * service, same as `createManualQuotationSchema`'s sibling — once
 * finalized/routed for approval, a quotation's core details shouldn't
 * shift under it. `items`, when sent, REPLACES the quotation's current
 * item set entirely rather than merging.
 */
export const updateQuotationSchema = companyFieldsSchema
  .extend({
    quotationReferenceNumber: z.string().trim().max(100).nullable().optional(),
    quotationDate: z.coerce.date().nullable().optional(),
    currency: z.string().trim().min(1).max(10).optional(),
    /** Direct edit of the quotation's total — only applied when `items` isn't also sent in the same request (items, when sent, are the authoritative source of the total; see `QuotationsService.update`). */
    totalAmount: z.coerce.number().positive().optional(),
    validUntil: z.coerce.date().nullable().optional(),
    deliveryTimelineDays: z.coerce.number().int().nonnegative().nullable().optional(),
    paymentTerms: z.string().trim().max(500).nullable().optional(),
    warranty: z.string().trim().max(500).nullable().optional(),
    quotationRemarks: z.string().trim().max(2000).nullable().optional(),
    items: z.array(quotationItemInputSchema).optional(),
  })
  .refine((v) => v.companyName === undefined || v.companyName.trim().length > 0, {
    message: 'Company name cannot be empty',
    path: ['companyName'],
  });

export const rejectQuotationSchema = z.object({
  remarks: z.string().trim().min(1, 'A reason is required to reject a quotation').max(1000),
});

export const quotationListQuerySchema = paginationQuerySchema.extend({
  requirement: objectIdSchema.optional(),
  vendor: objectIdSchema.optional(),
  status: z.enum(QuotationStatus).optional(),
});

export type UploadAttachmentInput = z.infer<typeof uploadAttachmentSchema>;
export type AttachmentIdParam = z.infer<typeof attachmentIdParamSchema>;
export type AttachmentFileParam = z.infer<typeof attachmentFileParamSchema>;
export type QuotationIdParam = z.infer<typeof quotationIdParamSchema>;
export type RequirementIdParam = z.infer<typeof requirementIdParamSchema>;
export type ComparisonQuery = z.infer<typeof comparisonQuerySchema>;
export type SaveQuotationFromAttachmentInput = z.infer<typeof saveQuotationFromAttachmentSchema>;
export type CreateManualQuotationInput = z.infer<typeof createManualQuotationSchema>;
export type RejectQuotationInput = z.infer<typeof rejectQuotationSchema>;
export type QuotationListQuery = z.infer<typeof quotationListQuerySchema>;
export type LinkVendorInput = z.infer<typeof linkVendorSchema>;
export type GenerateVendorLinkInput = z.infer<typeof generateVendorLinkSchema>;
export type UpdateQuotationInput = z.infer<typeof updateQuotationSchema>;
