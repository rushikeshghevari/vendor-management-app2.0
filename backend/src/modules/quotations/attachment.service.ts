import { promises as fs } from 'node:fs';
import type { HydratedDocument } from 'mongoose';
import { Types } from 'mongoose';
import { Requirement } from '@modules/requirements';
import { Vendor } from '@modules/vendors';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { AuditAction, AuditLog, EntityType, LogStatus } from '@shared/database';
import { MAX_FILES_PER_ATTACHMENT } from './quotations.constants';
import {
  AiExtractionStatus,
  AttachmentSourceMode,
  QuotationAttachment,
  type IQuotationAttachment,
  type IQuotationFile,
} from './quotation-attachment.model';
import { AIExtractionService } from './ai-extraction.service';
import type { UploadAttachmentInput } from './quotations.validation';

function toStoredFile(file: Express.Multer.File): Omit<IQuotationFile, '_id'> {
  return {
    originalName: file.originalname,
    storedName: file.filename,
    filePath: file.path,
    mimeType: file.mimetype,
    fileSizeBytes: file.size,
  };
}

/**
 * Owns a `QuotationAttachment`'s file lifecycle (upload, replace, delete,
 * download) and hands off to `AIExtractionService` for the extraction
 * step — the one caller that service has. `QuotationsService` only reads
 * a finished attachment's `aiExtractedData`/`files`, it never touches
 * Multer output or the AI provider directly.
 */
export class AttachmentService {
  private readonly aiExtraction = new AIExtractionService();

  /**
   * `actorId` is nullable — the public vendor portal (`vendor-portal.service.ts`)
   * calls this with `null` since a vendor submitting through their own
   * secure link has no authenticated `User` to attribute the upload to;
   * `createdBy` accepts `null` on every base schema for exactly this
   * reason. `vendorSubmissionId` is likewise portal-only, linking the
   * attachment back to the invitation it came from (internal
   * staff-initiated uploads have none).
   */
  async upload(
    actorId: string | null,
    input: UploadAttachmentInput,
    uploadedFiles: Express.Multer.File[],
    vendorSubmissionId?: string,
    sourceMode: AttachmentSourceMode = AttachmentSourceMode.Ai,
  ): Promise<HydratedDocument<IQuotationAttachment>> {
    if (uploadedFiles.length === 0) {
      throw ApiError.badRequest('At least one file is required');
    }
    if (uploadedFiles.length > MAX_FILES_PER_ATTACHMENT) {
      throw ApiError.badRequest(`A maximum of ${MAX_FILES_PER_ATTACHMENT} files is allowed per upload`);
    }

    const requirement = await Requirement.findOne({ _id: input.requirementId, isDeleted: false })
      .select('_id')
      .exec();
    if (!requirement) {
      throw ApiError.notFound('Requirement not found');
    }
    // Vendor is optional — "quotation creation must start immediately" without picking a vendor first.
    let vendor = null;
    if (input.vendorId) {
      vendor = await Vendor.findOne({ _id: input.vendorId, isDeleted: false }).select('_id').exec();
      if (!vendor) {
        throw ApiError.notFound('Vendor not found');
      }
    }

    const attachment = await QuotationAttachment.create({
      requirement: requirement._id,
      vendor: vendor?._id ?? null,
      vendorSubmission: vendorSubmissionId ?? null,
      files: uploadedFiles.map(toStoredFile),
      sourceMode,
      createdBy: actorId,
    });

    // "No AI extraction should run in Manual Entry mode" — extraction only
    // ever runs for the AI-assisted path. A manual-entry document is
    // stored and linked to its quotation exactly like an AI one, it just
    // never reaches `runExtraction`, so `aiExtractionStatus` stays at the
    // model's own `NOT_STARTED` default rather than moving through
    // PROCESSING/COMPLETED/FAILED/SKIPPED at all.
    if (sourceMode === AttachmentSourceMode.Ai) {
      await this.runExtraction(attachment);
    }
    await this.audit(AuditAction.Create, attachment._id, actorId, [
      { field: 'files', oldValue: null, newValue: uploadedFiles.map((f) => f.originalname) },
    ]);
    return attachment;
  }

  /** Re-runs AI extraction against the attachment's current files — used both right after upload and by `POST /quotations/attachments/:id/reextract` (e.g. after a file replacement). Never throws: a failed/unavailable extraction leaves the attachment in the `FAILED`/`SKIPPED` state for the user to fall back to manual entry, per "AI must never be mandatory." */
  async runExtraction(attachment: HydratedDocument<IQuotationAttachment>): Promise<void> {
    if (!this.aiExtraction.isAvailable) {
      attachment.aiExtractionStatus = AiExtractionStatus.Skipped;
      attachment.aiFailureReason = 'No AI provider is configured';
      await attachment.save();
      return;
    }

    attachment.aiExtractionStatus = AiExtractionStatus.Processing;
    await attachment.save();

    try {
      const rawFiles = await Promise.all(
        attachment.files.map(async (file) => ({
          buffer: await fs.readFile(file.filePath),
          mimeType: file.mimeType,
          fileName: file.originalName,
        })),
      );

      const result = await this.aiExtraction.extract(rawFiles);

      attachment.aiExtractionStatus = AiExtractionStatus.Completed;
      attachment.aiProvider = result.provider;
      attachment.aiExtractedData = result.data as unknown as Record<string, unknown>;
      attachment.aiOverallConfidence = result.overallConfidence;
      attachment.aiExtractedAt = new Date();
      attachment.aiFailureReason = null;
    } catch (error) {
      attachment.aiExtractionStatus = AiExtractionStatus.Failed;
      attachment.aiFailureReason = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Quotation AI extraction failed', {
        attachmentId: attachment._id.toString(),
        error,
      });
    }

    await attachment.save();
  }

  async getById(attachmentId: string): Promise<HydratedDocument<IQuotationAttachment>> {
    const doc = await QuotationAttachment.findOne({ _id: attachmentId, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Attachment not found');
    }
    return doc;
  }

  async addFiles(
    actorId: string,
    attachmentId: string,
    uploadedFiles: Express.Multer.File[],
  ): Promise<HydratedDocument<IQuotationAttachment>> {
    if (uploadedFiles.length === 0) {
      throw ApiError.badRequest('At least one file is required');
    }
    const attachment = await this.getById(attachmentId);
    this.assertNotFinalized(attachment);

    if (attachment.files.length + uploadedFiles.length > MAX_FILES_PER_ATTACHMENT) {
      throw ApiError.badRequest(`A maximum of ${MAX_FILES_PER_ATTACHMENT} files is allowed per attachment`);
    }

    attachment.files.push(...uploadedFiles.map(toStoredFile));
    attachment.updatedBy = new Types.ObjectId(actorId);
    await attachment.save();

    await this.audit(AuditAction.Update, attachment._id, actorId, [
      { field: 'files', oldValue: null, newValue: uploadedFiles.map((f) => f.originalname) },
    ]);
    return attachment;
  }

  async deleteFile(
    actorId: string,
    attachmentId: string,
    fileId: string,
  ): Promise<HydratedDocument<IQuotationAttachment>> {
    const attachment = await this.getById(attachmentId);
    this.assertNotFinalized(attachment);

    const file = attachment.files.id(fileId);
    if (!file) {
      throw ApiError.notFound('File not found');
    }
    if (attachment.files.length === 1) {
      throw ApiError.badRequest('An attachment must have at least one file — delete the attachment instead');
    }

    const filePath = file.filePath;
    attachment.files.pull(fileId);
    attachment.updatedBy = new Types.ObjectId(actorId);
    await attachment.save();

    await fs.unlink(filePath).catch((error: unknown) => {
      logger.error('Failed to remove a deleted attachment file from disk', { filePath, error });
    });

    await this.audit(AuditAction.Update, attachment._id, actorId, [
      { field: 'files', oldValue: file.originalName, newValue: null },
    ]);
    return attachment;
  }

  async getFileForDownload(attachmentId: string, fileId: string): Promise<IQuotationFile> {
    const attachment = await this.getById(attachmentId);
    const file = attachment.files.id(fileId);
    if (!file) {
      throw ApiError.notFound('File not found');
    }
    return file;
  }

  private assertNotFinalized(attachment: HydratedDocument<IQuotationAttachment>): void {
    if (attachment.quotation) {
      throw ApiError.badRequest('Files cannot be changed after the quotation has been saved');
    }
  }

  /** `performedBy: null` for a portal (vendor) upload — there's no `User` to attribute it to, and `AuditLog.performedBy` already accepts `null` for exactly this reason (see every other base schema's `createdBy`). */
  private async audit(
    action: AuditAction,
    entityId: Types.ObjectId,
    actorId: string | null,
    changes: { field: string; oldValue: unknown; newValue: unknown }[],
  ): Promise<void> {
    await AuditLog.create({
      entityType: EntityType.QuotationAttachment,
      entityId,
      action,
      changes,
      performedBy: actorId,
      status: LogStatus.Success,
    });
  }
}
