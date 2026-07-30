import { promises as fs } from 'node:fs';
import crypto from 'node:crypto';
import type { QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import { hashToken } from '@shared/security';
import { env } from '@config/env';
import {
  AuditAction,
  AuditLog,
  Counter,
  CounterKey,
  EntityType,
  LogStatus,
  RecordStatus,
} from '@shared/database';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { formatVendorCode } from './vendors.constants';
import type {
  VendorDetailDto,
  VendorDocumentDto,
  VendorListResponseDto,
  VendorSummaryDto,
} from './vendors.dto';
import { Vendor, VendorStatus, type IVendor } from './vendors.model';
import { VendorDocument, VendorDocumentVerificationStatus, type IVendorDocument } from './vendor-document.model';
import { VendorOnboardingToken, OnboardingTokenType } from './vendor-onboarding.model';
import type { VendorListFilters } from './vendors.types';
import { NotificationsService } from '@modules/notifications/notifications.service';
import { NotificationPriority, NotificationType } from '@modules/notifications/notifications.model';

export interface VendorCheckResultDto {
  exists: boolean;
  vendor: VendorDetailDto | null;
  isActive: boolean;
  isComplete: boolean;
  missingFields: string[];
  gstStatus: 'PRESENT' | 'MISSING';
  panStatus: 'PRESENT' | 'MISSING';
  bankStatus: 'PRESENT' | 'MISSING';
  upiStatus: 'PRESENT' | 'MISSING';
  documentsStatus: 'VERIFIED' | 'UNVERIFIED' | 'MISSING';
}
import type {
  CreateVendorInput,
  UpdateVendorInput,
  UpdateVendorStatusInput,
  UploadVendorDocumentInput,
} from './vendors.validation';
import type { VendorOnboardingCheckExistingInput } from './vendor-onboarding.validation';



function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Strips `undefined`-valued keys (left by zod's `.optional()` fields the client omitted) so the result satisfies Mongoose's `exactOptionalPropertyTypes`-checked write types, which distinguish "key absent" from "key present but undefined" — the return type drops `undefined` from every value union, not just from `Partial`'s already-optional keys. */
function omitUndefined<T extends object>(input: T): Partial<{ [K in keyof T]: Exclude<T[K], undefined> }> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as Partial<{
    [K in keyof T]: Exclude<T[K], undefined>;
  }>;
}

function isDuplicateKeyError(error: unknown): error is { code: 11000; keyPattern?: Record<string, unknown> } {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === 11000;
}

function toSummaryDto(doc: IVendor): VendorSummaryDto {
  return {
    id: doc._id.toString(),
    vendorCode: doc.vendorCode,
    companyName: doc.companyName,
    email: doc.email,
    mobileNumber: doc.mobileNumber,
    vendorType: doc.vendorType,
    category: doc.category,
    status: doc.status,
  };
}

function toDocumentDto(doc: IVendorDocument): VendorDocumentDto {
  return {
    id: doc._id.toString(),
    documentType: doc.documentType,
    fileName: doc.fileName,
    fileSizeBytes: doc.fileSizeBytes,
    mimeType: doc.mimeType,
    expiryDate: doc.expiryDate,
    verificationStatus: doc.verificationStatus,
    verificationRemarks: doc.verificationRemarks,
    verifiedBy: doc.verifiedBy ? doc.verifiedBy.toString() : null,
    verifiedAt: doc.verifiedAt,
    createdAt: doc.createdAt,
  };
}

function toDetailDto(doc: IVendor, documents: IVendorDocument[]): VendorDetailDto {
  return {
    ...toSummaryDto(doc),
    legalName: doc.legalName,
    constitutionType: doc.constitutionType,
    gstin: doc.gstin,
    pan: doc.pan,
    msmeNumber: doc.msmeNumber,
    contactPerson: doc.contactPerson,
    alternateMobile: doc.alternateMobile,
    alternateEmail: doc.alternateEmail,
    website: doc.website,
    address: doc.address,
    city: doc.city,
    district: doc.district,
    state: doc.state,
    country: doc.country,
    pincode: doc.pincode,
    bankName: doc.bankName,
    bankBranchName: doc.bankBranchName,
    accountHolderName: doc.accountHolderName,
    ifscCode: doc.ifscCode,
    upiId: doc.upiId,
    paymentTerms: doc.paymentTerms,
    currency: doc.currency,
    blacklistReason: doc.blacklistReason,
    approvedBy: doc.approvedBy ? doc.approvedBy.toString() : null,
    approvedDate: doc.approvedDate,
    totalPurchaseAmount: Number(doc.totalPurchaseAmount.toString()),
    notes: doc.notes,
    documents: documents.map(toDocumentDto),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Vendors module — business logic.
 *
 * Covers everything a staff user does with a vendor record directly:
 * create/edit, list/detail, activate/deactivate/blacklist, and the
 * document checklist (GST cert, PAN, ...). Vendor *self-service*
 * onboarding via the public link (`VendorPortalService`) is a separate,
 * unauthenticated surface that ultimately produces the same `Vendor`
 * record — see that service's own doc comment for how the two connect.
 */
export class VendorsService {
  private readonly notificationsService = new NotificationsService();

  async list(filters: VendorListFilters): Promise<VendorListResponseDto> {
    const filter: QueryFilter<IVendor> = { isDeleted: false };
    if (filters.status) {
      filter.status = filters.status;
    }
    if (filters.vendorType) {
      filter.vendorType = filters.vendorType;
    }
    if (filters.category) {
      filter.category = filters.category;
    }
    if (filters.search) {
      const regex = new RegExp(escapeRegExp(filters.search), 'i');
      filter.$or = [{ companyName: regex }, { vendorCode: regex }, { email: regex }];
    }

    const skip = getSkip(filters.page, filters.limit);
    const [docs, totalItems] = await Promise.all([
      Vendor.find(filter).sort({ companyName: 1 }).skip(skip).limit(filters.limit).exec(),
      Vendor.countDocuments(filter).exec(),
    ]);

    return {
      items: docs.map(toSummaryDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
    };
  }

  async checkExisting(input: VendorOnboardingCheckExistingInput): Promise<VendorCheckResultDto> {
    const conditions: QueryFilter<IVendor>[] = [];
    if (input.gstin?.trim()) {
      conditions.push({ gstin: input.gstin.trim() });
    }
    if (input.pan?.trim()) {
      conditions.push({ pan: input.pan.trim() });
    }
    if (input.mobileNumber?.trim()) {
      conditions.push({ mobileNumber: input.mobileNumber.trim() });
    }
    if (input.email?.trim()) {
      conditions.push({ email: input.email.trim() });
    }

    if (conditions.length === 0) {
      return {
        exists: false,
        vendor: null,
        isActive: false,
        isComplete: false,
        missingFields: [],
        gstStatus: 'MISSING',
        panStatus: 'MISSING',
        bankStatus: 'MISSING',
        upiStatus: 'MISSING',
        documentsStatus: 'MISSING',
      };
    }

    const doc = await Vendor.findOne({ isDeleted: false, $or: conditions }).exec();
    if (!doc) {
      return {
        exists: false,
        vendor: null,
        isActive: false,
        isComplete: false,
        missingFields: [],
        gstStatus: 'MISSING',
        panStatus: 'MISSING',
        bankStatus: 'MISSING',
        upiStatus: 'MISSING',
        documentsStatus: 'MISSING',
      };
    }

    const documents = await VendorDocument.find({ vendor: doc._id, isDeleted: false }).exec();
    const vendorDetail = toDetailDto(doc, documents);

    const hasGst = Boolean(doc.gstin && doc.gstin.trim());
    const hasPan = Boolean(doc.pan && doc.pan.trim());
    const hasBank = Boolean(doc.bankName && (doc.accountHolderName || doc.bankBranchName));
    const hasUpi = Boolean(doc.upiId && doc.upiId.trim());

    const hasVerifiedDocs = documents.some((d) => d.verificationStatus === VendorDocumentVerificationStatus.Approved);
    const hasAnyDocs = documents.length > 0;

    const missingFields: string[] = [];
    if (!hasGst) missingFields.push('GSTIN');
    if (!hasPan) missingFields.push('PAN');
    if (!hasBank) missingFields.push('Bank Details');
    if (!hasUpi) missingFields.push('UPI ID');
    if (!hasVerifiedDocs) missingFields.push('Verified Documents');

    const isActive = doc.status === VendorStatus.Active;
    const isComplete = hasGst && hasPan && hasBank && hasVerifiedDocs;

    return {
      exists: true,
      vendor: vendorDetail,
      isActive,
      isComplete,
      missingFields,
      gstStatus: hasGst ? 'PRESENT' : 'MISSING',
      panStatus: hasPan ? 'PRESENT' : 'MISSING',
      bankStatus: hasBank ? 'PRESENT' : 'MISSING',
      upiStatus: hasUpi ? 'PRESENT' : 'MISSING',
      documentsStatus: hasVerifiedDocs ? 'VERIFIED' : hasAnyDocs ? 'UNVERIFIED' : 'MISSING',
    };
  }

  async getById(id: string): Promise<VendorDetailDto> {
    const doc = await Vendor.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Vendor not found');
    }
    const documents = await VendorDocument.find({ vendor: doc._id, isDeleted: false }).exec();
    return toDetailDto(doc, documents);
  }

  async invite(
    actorId: string,
    id: string,
    input: { requirementId?: string; contactEmail?: string },
  ): Promise<{ portalUrl: string; submissionId: string; tokenExpiresAt: Date }> {
    const vendor = await Vendor.findOne({ _id: id, isDeleted: false }).exec();
    if (!vendor) throw ApiError.notFound('Vendor not found');

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const tokenDoc = await VendorOnboardingToken.create({
      tokenHash: hashToken(rawToken),
      vendor: vendor._id,
      requirement: input.requirementId ? new Types.ObjectId(input.requirementId) : null,
      type: OnboardingTokenType.Onboarding,
      expiresAt,
      issuedBy: actorId,
    });

    return {
      portalUrl: `${env.CLIENT_URL}/vendor-portal/${rawToken}`,
      submissionId: tokenDoc._id.toString(),
      tokenExpiresAt: expiresAt,
    };
  }

  async create(actorId: string, input: CreateVendorInput): Promise<VendorDetailDto> {
    const maxAttempts = 3;
    let doc: IVendor | undefined;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const seq = await Counter.getNextSequence(CounterKey.Vendor);
      const vendorCode = formatVendorCode(seq);
      try {
        doc = await Vendor.create({ ...omitUndefined(input), vendorCode, createdBy: actorId });
        break;
      } catch (error) {
        const isCodeConflict = isDuplicateKeyError(error) && Object.keys(error.keyPattern ?? {}).includes('vendorCode');
        if (isCodeConflict && attempt < maxAttempts) {
          continue;
        }
        throw this.translateWriteError(error);
      }
    }

    await this.audit(AuditAction.Create, doc!._id, actorId, []);
    return this.getById(doc!._id.toString());
  }

  async update(actorId: string, id: string, input: UpdateVendorInput): Promise<VendorDetailDto> {
    const doc = await Vendor.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Vendor not found');
    }

    Object.assign(doc, omitUndefined(input));
    doc.updatedBy = new Types.ObjectId(actorId);

    try {
      await doc.save();
    } catch (error) {
      throw this.translateWriteError(error);
    }

    await this.audit(AuditAction.Update, doc._id, actorId, []);
    return this.getById(id);
  }



  /** Also the "approve"/"verify" and "blacklist" action — every `VendorStatus` transition (`vendors:approve` for Active/Inactive/PendingVerification, `vendors:blacklist` specifically for Blacklisted, enforced at the route layer) goes through this one method so `approvedBy`/`approvedDate` and the blacklist-reason invariant stay consistent no matter which direction the transition came from. */
  async updateStatus(actorId: string, id: string, input: UpdateVendorStatusInput): Promise<VendorDetailDto> {
    const doc = await Vendor.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Vendor not found');
    }

    const previousStatus = doc.status;
    doc.status = input.status;
    if (input.status === VendorStatus.Blocked && !input.blacklistReason) {
      throw ApiError.badRequest('A reason is required to block a vendor');
    }

    if (input.status !== VendorStatus.Blocked) {
      doc.blacklistReason = null;
    } else {
      doc.blacklistReason = input.blacklistReason ?? null;
    }

    if (input.status === VendorStatus.Active && previousStatus !== VendorStatus.Active) {
      doc.approvedBy = new Types.ObjectId(actorId);
      doc.approvedDate = new Date();
    }
    doc.updatedBy = new Types.ObjectId(actorId);

    try {
      await doc.save();
    } catch (error) {
      throw this.translateWriteError(error);
    }

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: previousStatus, newValue: input.status },
    ]);

    if (input.status === VendorStatus.Active && previousStatus !== VendorStatus.Active) {
      await this.notifyOnboardingOwner();
    }

    return this.getById(id);
  }

  async listDocuments(vendorId: string): Promise<VendorDocumentDto[]> {
    await this.assertVendorExists(vendorId);
    const documents = await VendorDocument.find({ vendor: vendorId, isDeleted: false }).exec();
    return documents.map(toDocumentDto);
  }

  async uploadDocument(
    actorId: string,
    vendorId: string,
    input: UploadVendorDocumentInput,
    file: Express.Multer.File,
  ): Promise<VendorDocumentDto> {
    await this.assertVendorExists(vendorId);

    const doc = await VendorDocument.create({
      vendor: vendorId,
      documentType: input.documentType,
      fileName: file.originalname,
      filePath: file.path,
      mimeType: file.mimetype,
      fileSizeBytes: file.size,
      expiryDate: input.expiryDate ?? null,
      createdBy: actorId,
    });

    return toDocumentDto(doc);
  }

  /** Accounts' "Approve" decision. */
  async verifyDocument(actorId: string, vendorId: string, documentId: string): Promise<VendorDocumentDto> {
    return this.decideOnDocument(actorId, vendorId, documentId, VendorDocumentVerificationStatus.Approved, null);
  }

  /** Accounts' "Reject" decision — a reason is mandatory, same convention as `QuotationsService.reject`. */
  async rejectDocument(actorId: string, vendorId: string, documentId: string, remarks: string): Promise<VendorDocumentDto> {
    return this.decideOnDocument(actorId, vendorId, documentId, VendorDocumentVerificationStatus.Rejected, remarks);
  }

  /** Accounts' "Request Re-upload" decision — the document stays on file (unlike a reject, which is terminal for that specific upload) but the vendor sees a clear reason to upload a fresh one. */
  async requestDocumentReupload(
    actorId: string,
    vendorId: string,
    documentId: string,
    remarks: string,
  ): Promise<VendorDocumentDto> {
    return this.decideOnDocument(actorId, vendorId, documentId, VendorDocumentVerificationStatus.ReuploadRequested, remarks);
  }

  private async decideOnDocument(
    actorId: string,
    vendorId: string,
    documentId: string,
    verificationStatus: VendorDocumentVerificationStatus,
    remarks: string | null,
  ): Promise<VendorDocumentDto> {
    const doc = await VendorDocument.findOne({ _id: documentId, vendor: vendorId, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Document not found');
    }
    const previousStatus = doc.verificationStatus;
    doc.verificationStatus = verificationStatus;
    doc.verificationRemarks = remarks;
    doc.verifiedBy = new Types.ObjectId(actorId);
    doc.verifiedAt = new Date();
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.StatusChange, doc.vendor, actorId, [
      { field: `document:${doc._id.toString()}.verificationStatus`, oldValue: previousStatus, newValue: verificationStatus },
    ]);

    return toDocumentDto(doc);
  }

  async deleteDocument(actorId: string, vendorId: string, documentId: string): Promise<void> {
    const doc = await VendorDocument.findOne({ _id: documentId, vendor: vendorId, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Document not found');
    }
    doc.status = RecordStatus.Archived;
    doc.isDeleted = true;
    doc.deletedAt = new Date();
    doc.deletedBy = new Types.ObjectId(actorId);
    await doc.save();

    await fs.unlink(doc.filePath).catch((error: unknown) => {
      logger.error('Failed to remove a deleted vendor document from disk', { filePath: doc.filePath, error });
    });
  }

  private async assertVendorExists(vendorId: string): Promise<void> {
    const exists = await Vendor.exists({ _id: vendorId, isDeleted: false });
    if (!exists) {
      throw ApiError.notFound('Vendor not found');
    }
  }

  private async notifyOnboardingOwner(): Promise<void> {
    // TODO: Notify owner of onboarding token when active
  }

  private translateWriteError(error: unknown): unknown {
    if (isDuplicateKeyError(error)) {
      const field = Object.keys(error.keyPattern ?? {})[0];
      if (field === 'gstin') {
        return ApiError.conflict('A vendor with this GSTIN already exists');
      }
      if (field === 'vendorCode') {
        return ApiError.conflict('A vendor with this code already exists');
      }
      return ApiError.conflict('Vendor already exists');
    }
    return error;
  }

  private async audit(
    action: AuditAction,
    entityId: Types.ObjectId,
    actorId: string,
    changes: { field: string; oldValue: unknown; newValue: unknown }[],
  ): Promise<void> {
    await AuditLog.create({
      entityType: EntityType.Vendor,
      entityId,
      action,
      changes,
      performedBy: actorId,
      status: LogStatus.Success,
    });
  }

  async getPendingSubmissions(): Promise<VendorSummaryDto[]> {
    const docs = await Vendor.find({
      isDeleted: false,
      status: { $in: [VendorStatus.OnboardingSubmitted, VendorStatus.UnderReview] },
    })
      .sort({ updatedAt: -1 })
      .exec();
    return docs.map(toSummaryDto);
  }

  async approveOnboarding(actorId: string, vendorId: string): Promise<VendorDetailDto> {
    const doc = await Vendor.findOne({ _id: vendorId, isDeleted: false }).exec();
    if (!doc) throw ApiError.notFound('Vendor not found');

    const previousStatus = doc.status;
    doc.status = VendorStatus.Active;
    doc.approvedBy = new Types.ObjectId(actorId);
    doc.approvedDate = new Date();

    await doc.save();

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: previousStatus, newValue: VendorStatus.Active },
    ]);

    // Send Notification to issuer/Dept User
    if (doc.createdBy) {
      await this.notificationsService.notify({
        userId: doc.createdBy.toString(),
        type: NotificationType.VendorApproved,
        templateData: { vendorName: doc.companyName },
        entityType: EntityType.Vendor,
        entityId: doc._id,
        priority: NotificationPriority.High,
        metadata: { vendorId: doc._id.toString(), vendorName: doc.companyName, status: VendorStatus.Active },
      }).catch((err) => logger.error('Failed to send vendor approved notification', err));
    }

    return this.getById(vendorId);
  }

  async rejectOnboarding(actorId: string, vendorId: string, reason: string): Promise<VendorDetailDto> {
    if (!reason?.trim()) throw ApiError.badRequest('Rejection reason is required');

    const doc = await Vendor.findOne({ _id: vendorId, isDeleted: false }).exec();
    if (!doc) throw ApiError.notFound('Vendor not found');

    const previousStatus = doc.status;
    doc.status = VendorStatus.Rejected;
    doc.rejectionReason = reason.trim();

    await doc.save();

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: previousStatus, newValue: VendorStatus.Rejected },
      { field: 'rejectionReason', oldValue: null, newValue: reason.trim() },
    ]);

    return this.getById(vendorId);
  }

  async requestChanges(actorId: string, vendorId: string, remarks: string): Promise<{ portalUrl: string; tokenExpiresAt: Date }> {
    if (!remarks?.trim()) throw ApiError.badRequest('Remarks detailing requested changes are required');

    const doc = await Vendor.findOne({ _id: vendorId, isDeleted: false }).exec();
    if (!doc) throw ApiError.notFound('Vendor not found');

    doc.status = VendorStatus.OnboardingPending;
    doc.requestedChangesRemarks = remarks.trim();
    await doc.save();

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await VendorOnboardingToken.create({
      tokenHash: hashToken(rawToken),
      vendor: doc._id,
      type: OnboardingTokenType.Update,
      expiresAt,
      issuedBy: actorId,
    });

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: doc.status, newValue: VendorStatus.OnboardingPending },
      { field: 'requestedChangesRemarks', oldValue: null, newValue: remarks.trim() },
    ]);

    return {
      portalUrl: `${env.CLIENT_URL}/vendor-portal/${rawToken}`,
      tokenExpiresAt: expiresAt,
    };
  }
}
