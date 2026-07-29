import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  polymorphicEntityFields,
  RecordStatus,
} from '@shared/database';
import type { IBaseDocument, EntityType } from '@shared/database';

/**
 * Generic, reusable file-storage record. Every module attaches files
 * (PO PDFs, GRN photos, invoice PDFs, payment receipts, requirement
 * attachments) by referencing a `File` document — never by embedding
 * file metadata or creating a module-specific attachment collection.
 * `VendorDocument` is the one deliberate exception: it carries
 * vendor-specific verification workflow (`documentType`, `verifiedBy`,
 * expiry) that doesn't belong on a generic file record.
 */
export enum FileType {
  Attachment = 'ATTACHMENT',
  PdfExport = 'PDF_EXPORT',
  Photo = 'PHOTO',
  Signature = 'SIGNATURE',
  Other = 'OTHER',
}

export enum StorageProvider {
  Local = 'LOCAL',
  S3 = 'S3',
  AzureBlob = 'AZURE_BLOB',
  Gcs = 'GCS',
  Cloudinary = 'CLOUDINARY',
}

export interface IFile extends Document, IBaseDocument {
  entityType: EntityType;
  entityId: Types.ObjectId;
  fileType: FileType;
  originalName: string;
  storedName: string;
  mimeType: string;
  fileSize: number;
  storageProvider: StorageProvider;
  /** Path (local) or URL (cloud provider) needed to retrieve the file — opaque to the schema, meaningful to the storage layer. */
  storageUrl: string;
  uploadedBy: Types.ObjectId | null;
  status: RecordStatus;
}

const fileSchema = new Schema<IFile>({
  ...baseSchemaFields,
  ...polymorphicEntityFields,
  fileType: {
    type: String,
    enum: Object.values(FileType),
    required: true,
    default: FileType.Attachment,
  },
  originalName: { type: String, required: true, trim: true, maxlength: 255 },
  storedName: { type: String, required: true, trim: true, maxlength: 255 },
  mimeType: { type: String, required: true, trim: true },
  fileSize: { type: Number, required: true, min: 0 },
  storageProvider: {
    type: String,
    enum: Object.values(StorageProvider),
    required: true,
    default: StorageProvider.Local,
  },
  storageUrl: { type: String, required: true },
  uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(fileSchema);

// "Uploaded Date" from the field brief is `createdAt` (base `timestamps`) —
// a File record is created at the exact moment of upload, so a second,
// separately-tracked timestamp would just duplicate it.

fileSchema.index({ entityType: 1, entityId: 1 });
fileSchema.index({ uploadedBy: 1, createdAt: -1 });

export const File = getModel<IFile>('File', fileSchema);
