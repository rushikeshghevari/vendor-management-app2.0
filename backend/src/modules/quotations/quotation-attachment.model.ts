import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

/**
 * The AI-extraction *workflow* record — created the moment a vendor's
 * quotation document is uploaded, before a `Quotation` necessarily exists
 * yet (see the feature workflow: upload -> AI extracts -> user reviews ->
 * user edits -> save). Deliberately NOT built on the generic `File`
 * collection (`shared/upload/file.model.ts`) the way most attachments
 * are — that comment's own "VendorDocument is the one deliberate
 * exception" applies here too: this carries AI-extraction state
 * (`aiExtractionStatus`, `aiExtractedData`, `editedFields`) that has
 * nothing to do with generic file storage. The raw file(s) themselves are
 * still just metadata + a disk path (`files`), same shape `File` uses,
 * just embedded rather than a separate collection, since they're never
 * queried independent of their owning attachment.
 */
export enum AttachmentSourceMode {
  Ai = 'AI',
  Manual = 'MANUAL',
}

export enum AiExtractionStatus {
  NotStarted = 'NOT_STARTED',
  Processing = 'PROCESSING',
  Completed = 'COMPLETED',
  Failed = 'FAILED',
  /** AI was never attempted — the user chose Manual Entry from the start (see "AI must never be mandatory"). */
  Skipped = 'SKIPPED',
}

export interface IQuotationFile {
  _id: Types.ObjectId;
  originalName: string;
  storedName: string;
  filePath: string;
  mimeType: string;
  fileSizeBytes: number;
}

const quotationFileSchema = new Schema<IQuotationFile>(
  {
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    storedName: { type: String, required: true, trim: true, maxlength: 255 },
    filePath: { type: String, required: true },
    mimeType: { type: String, required: true, trim: true },
    fileSizeBytes: { type: Number, required: true, min: 0 },
  },
  { _id: true },
);

export interface IQuotationAttachment extends Document, IBaseDocument {
  requirement: Types.ObjectId;
  /** Optional — quotation creation must never depend on a Vendor being selected first. */
  vendor: Types.ObjectId | null;
  vendorSubmission: Types.ObjectId | null;
  /** Backfilled once the user saves the reviewed data as a real `Quotation` — `null` while still in the upload/review stage. */
  quotation: Types.ObjectId | null;
  /** "Multiple files per quotation" from the feature brief — e.g. a cover-letter PDF plus a pricing spreadsheet for the same vendor response. `Types.DocumentArray` (not a plain array) so individual files can be looked up/removed by their own `_id` via `.id()`/`.pull()` — see `attachment.service.ts`. */
  files: Types.DocumentArray<IQuotationFile>;
  sourceMode: AttachmentSourceMode;
  aiExtractionStatus: AiExtractionStatus;
  /** Which `AiProvider.name` produced `aiExtractedData` (e.g. `'gemini'`) — `null` when `sourceMode` is `MANUAL` or extraction hasn't run yet. */
  aiProvider: string | null;
  /** Raw structured `{field: {value, confidence}}` JSON exactly as the provider returned it (post-validation) — the audit trail for "what did AI actually say," independent of what the user later edited. */
  aiExtractedData: Record<string, unknown> | null;
  /** Average confidence across every extracted field — drives the review screen's overall AI-confidence badge. `null` until extraction completes. */
  aiOverallConfidence: number | null;
  aiExtractedAt: Date | null;
  aiFailureReason: string | null;
  /** Dot-paths of every field the user changed after AI extraction (e.g. `"items.0.unitPrice"`) — lets the review screen show "you edited this" separately from "AI got this wrong," and gives a signal for future prompt/model tuning. */
  editedFields: string[];
  status: RecordStatus;
}

const quotationAttachmentSchema = new Schema<IQuotationAttachment>({
  ...baseSchemaFields,
  requirement: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', default: null },
  vendorSubmission: { type: Schema.Types.ObjectId, ref: 'VendorSubmission', default: null },
  quotation: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
  files: { type: [quotationFileSchema], default: [] },
  sourceMode: {
    type: String,
    enum: Object.values(AttachmentSourceMode),
    required: true,
    default: AttachmentSourceMode.Manual,
  },
  aiExtractionStatus: {
    type: String,
    enum: Object.values(AiExtractionStatus),
    required: true,
    default: AiExtractionStatus.NotStarted,
  },
  aiProvider: { type: String, default: null },
  aiExtractedData: { type: Schema.Types.Mixed, default: null },
  aiOverallConfidence: { type: Number, default: null, min: 0, max: 100 },
  aiExtractedAt: { type: Date, default: null },
  aiFailureReason: { type: String, default: null },
  editedFields: { type: [String], default: [] },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(quotationAttachmentSchema);

quotationAttachmentSchema.index({ requirement: 1, vendor: 1, createdAt: -1 });
quotationAttachmentSchema.index({ quotation: 1 });
quotationAttachmentSchema.index({ vendorSubmission: 1 });

export const QuotationAttachment = getModel<IQuotationAttachment>(
  'QuotationAttachment',
  quotationAttachmentSchema,
);
