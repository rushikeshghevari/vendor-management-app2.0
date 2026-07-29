import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  ApprovalActionStatus,
  applyBaseSchema,
  baseSchemaFields,
  approvalActionSchema,
  getModel,
  type IApprovalAction,
  type IBaseDocument,
} from '@shared/database';
import { AttachmentSourceMode } from './quotation-attachment.model';

/** See DATABASE_ARCHITECTURE.md §8.2 for the full lifecycle diagram. */
export enum QuotationStatus {
  /** Newly created via AI Assisted or Manual Entry, not yet finalized — the vendor link is optional at this stage. */
  Draft = 'DRAFT',
  Submitted = 'SUBMITTED',
  UnderReview = 'UNDER_REVIEW',
  Shortlisted = 'SHORTLISTED',
  NotSelected = 'NOT_SELECTED',
  Selected = 'SELECTED',
  PendingDirectorApproval = 'PENDING_DIRECTOR_APPROVAL',
  PendingCeoApproval = 'PENDING_CEO_APPROVAL',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  Expired = 'EXPIRED',
  ConvertedToPo = 'CONVERTED_TO_PO',
  Cancelled = 'CANCELLED',
  /** Chosen as the winning quotation by staff — required before a Vendor Portal link can be generated. */
  Finalized = 'FINALIZED',
}

export enum ApprovalRoute {
  Director = 'DIRECTOR',
  Ceo = 'CEO',
}

/**
 * Copied verbatim from the matched `ApprovalMatrix` tier the moment this
 * quotation is routed for approval. Later edits to `ApprovalMatrix` must
 * never change this quotation's routing retroactively — see
 * DATABASE_ARCHITECTURE.md §6.
 */
export interface IApprovalMatrixSnapshot {
  approvalMatrix: Types.ObjectId | null;
  minAmount: Types.Decimal128 | null;
  maxAmount: Types.Decimal128 | null;
  director1: Types.ObjectId | null;
  director2: Types.ObjectId | null;
  ceo: Types.ObjectId | null;
  capturedAt: Date | null;
}

const approvalMatrixSnapshotSchema = new Schema<IApprovalMatrixSnapshot>(
  {
    approvalMatrix: { type: Schema.Types.ObjectId, ref: 'ApprovalMatrix', default: null },
    minAmount: { type: Schema.Types.Decimal128, default: null },
    maxAmount: { type: Schema.Types.Decimal128, default: null },
    director1: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    director2: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    ceo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    capturedAt: { type: Date, default: null },
  },
  { _id: false },
);

export interface IQuotationApprovals {
  director1: IApprovalAction;
  director2: IApprovalAction;
  ceo: IApprovalAction;
}

const quotationApprovalsSchema = new Schema<IQuotationApprovals>(
  {
    director1: { type: approvalActionSchema, default: () => ({}) },
    director2: { type: approvalActionSchema, default: () => ({}) },
    ceo: { type: approvalActionSchema, default: () => ({}) },
  },
  { _id: false },
);

export interface IQuotation extends Document, IBaseDocument {
  requirement: Types.ObjectId;
  /** Optional — a quotation belongs to its Requirement first; Vendor Master linking can happen later (manually via "link vendor" or automatically once a portal link is generated). */
  vendor: Types.ObjectId | null;
  /** Snapshot of the vendor's company info as entered/extracted on this quotation — kept even if no Vendor Master record exists yet. */
  companyName: string;
  ownerName: string | null;
  gstNumber: string | null;
  panNumber: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  quotationReferenceNumber: string | null;
  /** As printed on the vendor's document — distinct from `createdAt` (when we recorded it). */
  quotationDate: Date | null;
  totalAmount: Types.Decimal128;
  currency: string;
  validUntil: Date | null;
  deliveryTimelineDays: number | null;
  paymentTerms: string | null;
  warranty: string | null;
  /** The vendor's own remarks *on the quotation document itself* (AI-extracted or typed in Manual Entry) — deliberately not named `remarks`, which `IBaseDocument` already reserves for a generic internal/admin note every collection carries. */
  quotationRemarks: string | null;
  status: QuotationStatus;
  approvalRoute: ApprovalRoute | null;
  approvalMatrixSnapshot: IApprovalMatrixSnapshot;
  approvals: IQuotationApprovals;
  /** Denormalized — whichever of director1/director2/ceo still owe a decision; powers the "pending my approval" dashboard query without traversing `approvals`. */
  pendingApproverIds: Types.ObjectId[];
  finalApprovalStatus: ApprovalActionStatus;
  /** `AI` when this quotation was saved from a reviewed AI extraction, `MANUAL` when entered by hand from the start — see the AI-Assisted Quotation Upload feature brief. */
  sourceMode: AttachmentSourceMode;
  /** The `QuotationAttachment` this was saved from, if any — `null` for quotations entered fully manually with no uploaded document. */
  sourceAttachment: Types.ObjectId | null;
}

const quotationSchema = new Schema<IQuotation>({
  ...baseSchemaFields,
  requirement: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', default: null },
  companyName: { type: String, trim: true, required: true, maxlength: 200 },
  ownerName: { type: String, trim: true, maxlength: 200, default: null },
  gstNumber: { type: String, trim: true, maxlength: 20, default: null },
  panNumber: { type: String, trim: true, maxlength: 20, default: null },
  contactPerson: { type: String, trim: true, maxlength: 200, default: null },
  phone: { type: String, trim: true, maxlength: 20, default: null },
  email: { type: String, trim: true, lowercase: true, maxlength: 200, default: null },
  address: { type: String, trim: true, maxlength: 1000, default: null },
  quotationReferenceNumber: { type: String, trim: true, default: null },
  quotationDate: { type: Date, default: null },
  totalAmount: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, default: 'INR' },
  validUntil: { type: Date, default: null },
  deliveryTimelineDays: { type: Number, default: null, min: 0 },
  paymentTerms: { type: String, trim: true, default: null },
  warranty: { type: String, trim: true, default: null },
  quotationRemarks: { type: String, trim: true, maxlength: 2000, default: null },
  status: {
    type: String,
    enum: Object.values(QuotationStatus),
    default: QuotationStatus.Draft,
    required: true,
  },
  approvalRoute: { type: String, enum: Object.values(ApprovalRoute), default: null },
  approvalMatrixSnapshot: { type: approvalMatrixSnapshotSchema, default: () => ({}) },
  approvals: { type: quotationApprovalsSchema, default: () => ({}) },
  pendingApproverIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  finalApprovalStatus: {
    type: String,
    enum: Object.values(ApprovalActionStatus),
    default: ApprovalActionStatus.Pending,
    required: true,
  },
  sourceMode: {
    type: String,
    enum: Object.values(AttachmentSourceMode),
    required: true,
    default: AttachmentSourceMode.Manual,
  },
  sourceAttachment: { type: Schema.Types.ObjectId, ref: 'QuotationAttachment', default: null },
});

applyBaseSchema(quotationSchema);

quotationSchema.index({ requirement: 1, status: 1 });
quotationSchema.index({ vendor: 1, createdAt: -1 });
quotationSchema.index({ pendingApproverIds: 1, status: 1 });

export const Quotation = getModel<IQuotation>('Quotation', quotationSchema);
