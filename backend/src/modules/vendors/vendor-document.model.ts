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
 * Vendor-specific document metadata (GST certificate, cancelled cheque,
 * ISO certs, ...) — distinct from the generic `File` collection because
 * this one carries vendor-specific verification workflow (`documentType`,
 * `verifiedBy`, `expiryDate`). Every other module's attachments use
 * `File` directly instead.
 */
export enum VendorDocumentType {
  GstCertificate = 'GST_CERTIFICATE',
  PanCard = 'PAN_CARD',
  CancelledCheque = 'CANCELLED_CHEQUE',
  CompanyRegistrationCertificate = 'COMPANY_REGISTRATION_CERTIFICATE',
  MsmeCertificate = 'MSME_CERTIFICATE',
  IsoCertificate = 'ISO_CERTIFICATE',
  AuthorizationLetter = 'AUTHORIZATION_LETTER',
  Other = 'OTHER',
}

/**
 * The Accounts workflow's own decision on one uploaded document —
 * deliberately separate from the base `status` (`RecordStatus`) field
 * below, which only ever means "active record vs archived/soft-deleted."
 * `verifiedBy`/`verifiedAt` stay generic (set on every decision, not just
 * Approved) so "who last acted on this, and when" reads the same way
 * regardless of which way they decided.
 */
export enum VendorDocumentVerificationStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  ReuploadRequested = 'REUPLOAD_REQUESTED',
}

export interface IVendorDocument extends Document, IBaseDocument {
  vendor: Types.ObjectId;
  vendorSubmission: Types.ObjectId | null;
  documentType: VendorDocumentType;
  fileName: string;
  filePath: string;
  mimeType: string;
  fileSizeBytes: number;
  expiryDate: Date | null;
  verificationStatus: VendorDocumentVerificationStatus;
  /** Accounts' reason for a Rejected/Reupload Requested decision — `null` while Pending or once Approved. */
  verificationRemarks: string | null;
  verifiedBy: Types.ObjectId | null;
  verifiedAt: Date | null;
  status: RecordStatus;
}

const vendorDocumentSchema = new Schema<IVendorDocument>({
  ...baseSchemaFields,
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
  vendorSubmission: { type: Schema.Types.ObjectId, ref: 'VendorSubmission', default: null },
  documentType: { type: String, enum: Object.values(VendorDocumentType), required: true },
  fileName: { type: String, required: true, trim: true },
  filePath: { type: String, required: true },
  mimeType: { type: String, required: true },
  fileSizeBytes: { type: Number, required: true, min: 0 },
  expiryDate: { type: Date, default: null },
  verificationStatus: {
    type: String,
    enum: Object.values(VendorDocumentVerificationStatus),
    default: VendorDocumentVerificationStatus.Pending,
    required: true,
  },
  verificationRemarks: { type: String, trim: true, maxlength: 1000, default: null },
  verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  verifiedAt: { type: Date, default: null },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(vendorDocumentSchema);

vendorDocumentSchema.index({ vendor: 1, documentType: 1 });
vendorDocumentSchema.index({ vendorSubmission: 1 });
vendorDocumentSchema.index({ vendor: 1, verificationStatus: 1 });

export const VendorDocument = getModel<IVendorDocument>('VendorDocument', vendorDocumentSchema);
