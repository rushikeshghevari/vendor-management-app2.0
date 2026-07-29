
import type { HydratedDocument } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import { Types } from 'mongoose';
import crypto from 'node:crypto';
import { Requirement, RequirementItem, type IRequirement } from '@modules/requirements';
import { Vendor, type IVendor } from '@modules/vendors';
import { User } from '@modules/users';
import { Role as RoleModel } from '@modules/auth';
import { Role as RoleConstant } from '@shared/constants';
import { ApprovalMatrix } from '@modules/director';
import { NotificationsService } from '@modules/notifications';
import {
  ActivityAction,
  ActivityLog,
  AuditAction,
  AuditLog,
  EntityType,
  LogStatus,
  ApprovalActionStatus,
  RecordStatus,
} from '@shared/database';
import { toDecimal128, buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import { hashToken } from '@shared/security';
import { env } from '@config/env';
import { AttachmentService } from './attachment.service';
import {
  toExtractedQuotationDataDto,
  type ActivityLogEntryDto,
  type ApprovalProgressEntryDto,
  type QuotationAttachmentFileDto,
  type QuotationAttachmentResponseDto,
  type QuotationAttachmentSummaryFileDto,
  type QuotationItemResponseDto,
  type QuotationListResponseDto,
  type QuotationResponseDto,
  type QuotationSummaryDto,
  type SubmitQuotationsResponseDto,
} from './quotations.dto';
import {
  AiExtractionStatus,
  AttachmentSourceMode,
  QuotationAttachment,
  type IQuotationAttachment,
} from './quotation-attachment.model';
import { Quotation, QuotationStatus, type IQuotation } from './quotations.model';
import { QuotationItem, type IQuotationItem } from './quotation-item.model';
import type { QuotationListFilters } from './quotations.types';
import type {
  CreateManualQuotationInput,
  GenerateVendorLinkInput,
  LinkVendorInput,
  RejectQuotationInput,
  SaveQuotationFromAttachmentInput,
  UpdateQuotationInput,
  UploadAttachmentInput,
} from './quotations.validation';
import { OnboardingTokenType, VendorOnboardingToken } from '@modules/vendors/vendor-onboarding.model';

type PopulatedRef = {
  _id: Types.ObjectId;
  requirementNumber?: string;
  title?: string;
  requestedBy?: Types.ObjectId;
  companyName?: string;
  email?: string;
};
type PopulatedQuotation = Omit<IQuotation, 'requirement' | 'vendor'> & {
  requirement: PopulatedRef;
  vendor: PopulatedRef | null;
};
type PopulatedAttachment = HydratedDocument<IQuotationAttachment> & {
  requirement: PopulatedRef;
  vendor: PopulatedRef | null;
};

/** Escapes regex metacharacters so a raw company name can be used safely inside a `RegExp`. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const REQUIREMENT_POPULATE = { path: 'requirement', select: 'requirementNumber title requestedBy' } as const;
const VENDOR_POPULATE = { path: 'vendor', select: 'companyName email' } as const;
/** Resolves *who* `approvalMatrixSnapshot.director1`/`director2`/`ceo` actually are, for `getById`'s "Approval Progress" — the snapshot only stores bare ids otherwise. */
const APPROVAL_DIRECTOR_POPULATE = [
  { path: 'approvalMatrixSnapshot.director1', select: 'firstName lastName' },
  { path: 'approvalMatrixSnapshot.director2', select: 'firstName lastName' },
  { path: 'approvalMatrixSnapshot.ceo', select: 'firstName lastName' },
] as const;

type PopulatedApprover = { _id: Types.ObjectId; firstName: string; lastName: string } | null;

/** Builds the "Approval Progress" rows `getById` returns — one per matrix role, `required: false` for roles this tier didn't name. */
function toApprovalProgress(doc: IQuotation): ApprovalProgressEntryDto[] {
  const snapshot = doc.approvalMatrixSnapshot as unknown as {
    director1: PopulatedApprover;
    director2: PopulatedApprover;
    ceo: PopulatedApprover;
  };
  const roles: ('director1' | 'director2' | 'ceo')[] = ['director1', 'director2', 'ceo'];
  return roles.map((role) => {
    const approver = snapshot?.[role] ?? null;
    const action = doc.approvals?.[role];
    return {
      role,
      required: Boolean(approver),
      approver: approver ? { id: approver._id.toString(), name: `${approver.firstName} ${approver.lastName}`.trim() } : null,
      status: action?.status ?? ApprovalActionStatus.Pending,
      actionedAt: action?.actionedAt ?? null,
      remarks: action?.remarks ?? null,
    };
  });
}

function toAttachmentFileDto(attachment: HydratedDocument<IQuotationAttachment>): QuotationAttachmentFileDto[] {
  return attachment.files.map((file) => ({
    id: file._id.toString(),
    originalName: file.originalName,
    mimeType: file.mimeType,
    fileSizeBytes: file.fileSizeBytes,
  }));
}

function toAttachmentResponseDto(attachment: PopulatedAttachment): QuotationAttachmentResponseDto {
  return {
    id: attachment._id.toString(),
    requirement: {
      id: attachment.requirement._id.toString(),
      requirementNumber: attachment.requirement.requirementNumber ?? '',
      title: attachment.requirement.title ?? '',
    },
    vendor: attachment.vendor
      ? {
          id: attachment.vendor._id.toString(),
          companyName: attachment.vendor.companyName ?? '',
          email: attachment.vendor.email ?? '',
        }
      : null,
    quotation: attachment.quotation ? attachment.quotation.toString() : null,
    files: toAttachmentFileDto(attachment),
    sourceMode: attachment.sourceMode,
    aiExtractionStatus: attachment.aiExtractionStatus,
    aiProvider: attachment.aiProvider,
    aiOverallConfidence: attachment.aiOverallConfidence,
    extractedData: attachment.aiExtractedData
      ? toExtractedQuotationDataDto(attachment.aiExtractedData as never)
      : null,
    aiFailureReason: attachment.aiFailureReason,
    editedFields: attachment.editedFields,
    createdAt: attachment.createdAt,
  };
}

function toAttachmentSummaryFiles(attachment: HydratedDocument<IQuotationAttachment>): QuotationAttachmentSummaryFileDto[] {
  return attachment.files.map((file) => ({
    attachmentId: attachment._id.toString(),
    fileId: file._id.toString(),
    originalName: file.originalName,
    mimeType: file.mimeType,
    fileSizeBytes: file.fileSizeBytes,
  }));
}

function toItemResponseDto(item: IQuotationItem): QuotationItemResponseDto {
  return {
    id: item._id.toString(),
    requirementItem: item.requirementItem.toString(),
    itemName: item.itemName,
    specification: item.specification,
    quantity: item.quantity,
    unit: item.unit,
    unitPrice: Number(item.unitPrice.toString()),
    discountPercent: item.discountPercent,
    taxRate: item.taxRate,
    taxAmount: Number(item.taxAmount.toString()),
    totalPrice: Number(item.totalPrice.toString()),
    deliveryDays: item.deliveryDays,
  };
}

function toSummaryDto(doc: PopulatedQuotation, attachmentCount: number): QuotationSummaryDto {
  return {
    id: doc._id.toString(),
    requirement: {
      id: doc.requirement._id.toString(),
      requirementNumber: doc.requirement.requirementNumber ?? '',
      title: doc.requirement.title ?? '',
    },
    vendor: doc.vendor
      ? {
          id: doc.vendor._id.toString(),
          companyName: doc.vendor.companyName ?? '',
          email: doc.vendor.email ?? '',
        }
      : null,
    companyName: doc.companyName,
    quotationReferenceNumber: doc.quotationReferenceNumber,
    totalAmount: Number(doc.totalAmount.toString()),
    currency: doc.currency,
    status: doc.status,
    deliveryTimelineDays: doc.deliveryTimelineDays,
    sourceMode: doc.sourceMode,
    attachmentCount,
    createdAt: doc.createdAt,
  };
}

/**
 * Quotations module — core business logic.
 *
 * Owns the `Quotation`/`QuotationItem` write path end-to-end: both ways a
 * quotation gets created (`saveFromAttachment` — the AI-review path, and
 * `createManual` — no attachment/AI involved at all, see "System must
 * continue working without AI"), plus list/detail/approve/reject.
 * `AttachmentService`/`AIExtractionService` are the upload+AI side; this
 * class only ever reads a *finished* attachment, never Multer output or a
 * provider directly.
 *
 * Deliberately simplified approval: real director/CEO multi-tier routing
 * (`ApprovalMatrix` lookup by amount, snapshotting `approvalMatrixSnapshot`)
 * is a substantial separate feature the existing schema anticipates but
 * this module doesn't implement — `approve`/`reject` here are a single
 * authorized-role decision (gated by the `quotations:approve`/
 * `quotations:reject` permissions already seeded to Director1/Director2/
 * CEO), recorded in `approvals.director1` as "the approver of record"
 * rather than routed to the specific matching tier. `pendingApproverIds`/
 * `approvalRoute`/`approvalMatrixSnapshot` are left at their schema
 * defaults, ready for that future routing logic to populate for real.
 */
export class QuotationsService {
  private readonly attachmentService = new AttachmentService();
  private readonly notificationsService = new NotificationsService();

  // ---- Attachments (upload / AI review) --------------------------------

  async uploadAttachment(
    actorId: string,
    input: UploadAttachmentInput,
    files: Express.Multer.File[],
  ): Promise<QuotationAttachmentResponseDto> {
    const attachment = await this.attachmentService.upload(actorId, input, files, undefined, input.sourceMode);
    const populated = (await attachment.populate([
      REQUIREMENT_POPULATE,
      VENDOR_POPULATE,
    ])) as PopulatedAttachment;

    await this.notifyUploadOutcome(populated);

    return toAttachmentResponseDto(populated);
  }

  async getAttachment(attachmentId: string): Promise<QuotationAttachmentResponseDto> {
    const attachment = await this.attachmentService.getById(attachmentId);
    const populated = (await attachment.populate([
      REQUIREMENT_POPULATE,
      VENDOR_POPULATE,
    ])) as PopulatedAttachment;
    return toAttachmentResponseDto(populated);
  }

  async addAttachmentFiles(
    actorId: string,
    attachmentId: string,
    files: Express.Multer.File[],
  ): Promise<QuotationAttachmentResponseDto> {
    await this.attachmentService.addFiles(actorId, attachmentId, files);
    return this.getAttachment(attachmentId);
  }

  async deleteAttachmentFile(
    actorId: string,
    attachmentId: string,
    fileId: string,
  ): Promise<QuotationAttachmentResponseDto> {
    await this.attachmentService.deleteFile(actorId, attachmentId, fileId);
    return this.getAttachment(attachmentId);
  }

  async reextractAttachment(attachmentId: string): Promise<QuotationAttachmentResponseDto> {
    const attachment = await this.attachmentService.getById(attachmentId);
    await this.attachmentService.runExtraction(attachment);
    return this.getAttachment(attachmentId);
  }

  private async notifyUploadOutcome(attachment: PopulatedAttachment): Promise<void> {
    const requirement = await Requirement.findById(attachment.requirement._id)
      .select('requestedBy title')
      .exec();
    if (!requirement) {
      return;
    }
    const recipientId = requirement.requestedBy.toString();
    const requirementTitle = requirement.title;
    const vendorName = attachment.vendor?.companyName ?? 'A vendor';

    try {
      await this.notificationsService.notifyQuotationReceived(
        recipientId,
        attachment._id.toString(),
        vendorName,
        requirementTitle,
      );

      if (attachment.aiExtractionStatus === AiExtractionStatus.Completed) {
        if ((attachment.aiOverallConfidence ?? 0) < 80) {
          await this.notificationsService.notifyManualReviewRequired(
            recipientId,
            attachment._id.toString(),
            requirementTitle,
          );
        } else {
          await this.notificationsService.notifyQuotationParsed(
            recipientId,
            attachment._id.toString(),
            requirementTitle,
          );
        }
      }
    } catch (error) {
      logger.error('Failed to send quotation-upload notification(s)', {
        attachmentId: attachment._id.toString(),
        error,
      });
    }
  }

  // ---- Creating a real Quotation ----------------------------------------

  async saveFromAttachment(
    actorId: string,
    attachmentId: string,
    input: SaveQuotationFromAttachmentInput,
  ): Promise<QuotationResponseDto> {
    const attachment = await this.attachmentService.getById(attachmentId);
    if (attachment.quotation) {
      throw ApiError.conflict('This attachment has already been saved as a quotation');
    }

    const quotation = await this.createQuotationAndItems(actorId, {
      requirementId: attachment.requirement.toString(),
      vendorId: attachment.vendor ? attachment.vendor.toString() : null,
      fields: input,
      sourceMode: AttachmentSourceMode.Ai,
      sourceAttachment: attachment._id,
    });

    attachment.quotation = quotation._id;
    attachment.editedFields = input.editedFields;
    await attachment.save();

    await this.audit(AuditAction.Create, quotation._id, actorId, []);

    return this.getById(quotation._id.toString());
  }

  /**
   * The minimal Manual Entry workflow: Company Name, Total Quotation
   * Amount, and the uploaded document are the only three required inputs
   * — "nothing else should be required." Every other field (items
   * included) starts blank and can be completed later via `update`, from
   * the quotation's own detail screen.
   */
  async createManual(actorId: string, input: CreateManualQuotationInput): Promise<QuotationResponseDto> {
    const quotation = await this.createQuotationAndItems(actorId, {
      requirementId: input.requirementId,
      vendorId: input.vendorId ?? null,
      fields: input,
      sourceMode: AttachmentSourceMode.Manual,
      sourceAttachment: null,
      totalAmountOverride: input.totalAmount,
    });

    await this.linkManualAttachment(input.attachmentId, quotation);

    await this.audit(AuditAction.Create, quotation._id, actorId, []);

    return this.getById(quotation._id.toString());
  }

  /**
   * Manual Entry's counterpart to `saveFromAttachment`'s own inline
   * `attachment.quotation = quotation._id` — separate because Manual
   * Entry's attachment is optional and uploaded independently (via the
   * same `POST /quotations/attachments` endpoint, `sourceMode: MANUAL`)
   * rather than being the one thing the whole save is reviewing, so it
   * needs its own ownership check. Vendor is no longer part of that check —
   * a quotation's vendor link is fully independent of which (if any) vendor
   * was set on its supporting attachment — only the requirement must match.
   */
  private async linkManualAttachment(attachmentId: string, quotation: HydratedDocument<IQuotation>): Promise<void> {
    const attachment = await this.attachmentService.getById(attachmentId);
    if (attachment.quotation) {
      throw ApiError.conflict('This attachment has already been saved as a quotation');
    }
    if (attachment.requirement.toString() !== quotation.requirement.toString()) {
      throw ApiError.badRequest('This attachment does not belong to this requirement');
    }
    attachment.quotation = quotation._id;
    await attachment.save();
  }

  private async createQuotationAndItems(
    actorId: string,
    options: {
      requirementId: string;
      vendorId: string | null;
      fields: SaveQuotationFromAttachmentInput;
      sourceMode: AttachmentSourceMode;
      sourceAttachment: Types.ObjectId | null;
      /** Manual Entry's directly-entered "Total Quotation Amount" — wins over the items-computed total when set, since Manual Entry's `items` are optional and often empty (an empty item list would otherwise always compute to 0). Never set by the AI-review path, whose total is always computed from its required `items`. */
      totalAmountOverride?: number;
    },
  ): Promise<HydratedDocument<IQuotation>> {
    const requirement = await Requirement.findOne({ _id: options.requirementId, isDeleted: false }).exec();
    if (!requirement) {
      throw ApiError.notFound('Requirement not found');
    }

    // Vendor is optional — "a quotation belongs to the Requirement first; Vendor
    // mapping is optional during quotation entry." Only look one up when an id was
    // explicitly passed (e.g. a caller that already knows which Vendor this is).
    let vendor: HydratedDocument<IVendor> | null = null;
    if (options.vendorId) {
      vendor = await Vendor.findOne({ _id: options.vendorId, isDeleted: false }).exec();
      if (!vendor) {
        throw ApiError.notFound('Vendor not found');
      }
    }

    for (const item of options.fields.items) {
      const exists = await RequirementItem.exists({ _id: item.requirementItem, requirement: requirement._id });
      if (!exists) {
        throw ApiError.badRequest(`Requirement item ${item.requirementItem} does not belong to this requirement`);
      }
    }

    const companyName = options.fields.companyName?.trim() || vendor?.companyName;
    if (!companyName) {
      throw ApiError.badRequest('Company name is required');
    }

    const { computedItems, totalAmount: computedTotalAmount } = this.computeItemTotals(options.fields.items);
    const totalAmount = options.totalAmountOverride ?? computedTotalAmount;

    const quotation = await Quotation.create({
      requirement: requirement._id,
      vendor: vendor?._id ?? null,
      companyName,
      ownerName: options.fields.ownerName ?? null,
      gstNumber: options.fields.gstNumber ?? vendor?.gstin ?? null,
      panNumber: options.fields.panNumber ?? vendor?.pan ?? null,
      contactPerson: options.fields.contactPerson ?? vendor?.contactPerson ?? null,
      phone: options.fields.phone ?? vendor?.mobileNumber ?? null,
      email: options.fields.email ?? vendor?.email ?? null,
      address: options.fields.address ?? vendor?.address ?? null,
      quotationReferenceNumber: options.fields.quotationReferenceNumber ?? null,
      quotationDate: options.fields.quotationDate ?? null,
      totalAmount: toDecimal128(totalAmount),
      currency: options.fields.currency,
      validUntil: options.fields.validUntil ?? null,
      deliveryTimelineDays: options.fields.deliveryTimelineDays ?? null,
      paymentTerms: options.fields.paymentTerms ?? null,
      warranty: options.fields.warranty ?? null,
      quotationRemarks: options.fields.quotationRemarks ?? null,
      status: QuotationStatus.Draft,
      sourceMode: options.sourceMode,
      sourceAttachment: options.sourceAttachment,
      createdBy: actorId,
    });

    await QuotationItem.insertMany(
      computedItems.map((item) => ({
        quotation: quotation._id,
        requirementItem: item.requirementItem,
        itemName: item.itemName,
        specification: item.specification ?? null,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: toDecimal128(item.unitPrice),
        discountPercent: item.discountPercent ?? 0,
        taxRate: item.taxRate ?? 0,
        taxAmount: toDecimal128(item.taxAmount),
        totalPrice: toDecimal128(item.totalPrice),
        deliveryDays: item.deliveryDays ?? null,
        createdBy: actorId,
      })),
    );

    try {
      await this.notificationsService.notifyQuotationSubmitted(actorId, quotation._id.toString(), requirement.title);
    } catch (error) {
      logger.error('Failed to send "quotation submitted" notification', {
        quotationId: quotation._id.toString(),
        error,
      });
    }

    await this.recordActivity(ActivityAction.Created, quotation._id, actorId, 'created this quotation');

    return quotation;
  }

  /** Shared by `createQuotationAndItems` and `update` — turns raw line-item input into the computed `taxAmount`/`totalPrice` per item plus the quotation's overall `totalAmount`. Returns `totalAmount: 0` for an empty `items` array (the minimal Manual Entry workflow's starting state). */
  private computeItemTotals(items: SaveQuotationFromAttachmentInput['items']): {
    computedItems: (SaveQuotationFromAttachmentInput['items'][number] & { taxAmount: number; totalPrice: number })[];
    totalAmount: number;
  } {
    const computedItems = items.map((item) => {
      const lineSubtotal = item.unitPrice * item.quantity;
      const discountAmount = lineSubtotal * ((item.discountPercent ?? 0) / 100);
      const taxableAmount = lineSubtotal - discountAmount;
      const taxAmount = taxableAmount * ((item.taxRate ?? 0) / 100);
      const totalPrice = taxableAmount + taxAmount;
      return { ...item, taxAmount, totalPrice };
    });
    const totalAmount = computedItems.reduce((sum, item) => sum + item.totalPrice, 0);
    return { computedItems, totalAmount };
  }

  /**
   * "Later, from Quotation Details, allow editing and completing the
   * remaining optional information if needed." Every field on
   * `UpdateQuotationInput` is optional — only what's actually sent is
   * changed, so a caller can patch just the company name, or just add
   * items, without resending the whole quotation. Restricted to Draft —
   * once a Department User submits a quotation to the Director
   * (`submitToDirector`), control passes to whichever Director reviews it;
   * the Department User can no longer edit it out from under that review.
   * A non-empty `items` array REPLACES the quotation's current item set
   * entirely and becomes the authoritative source for `totalAmount`
   * (recomputed from those items) — a directly-sent `totalAmount` is only
   * applied when `items` is absent or empty, so `QuotationForm`'s (mobile)
   * habit of always including `items: []` for a Manual Entry quotation
   * that never had any doesn't silently zero out the total every time an
   * unrelated field (e.g. GST number) is edited.
   */
  async update(actorId: string, id: string, input: UpdateQuotationInput): Promise<QuotationResponseDto> {
    const doc = await Quotation.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Quotation not found');
    }
    if (doc.status !== QuotationStatus.Draft) {
      throw ApiError.badRequest('Only a draft quotation can be edited');
    }

    if (input.companyName !== undefined) doc.companyName = input.companyName;
    if (input.ownerName !== undefined) doc.ownerName = input.ownerName;
    if (input.gstNumber !== undefined) doc.gstNumber = input.gstNumber;
    if (input.panNumber !== undefined) doc.panNumber = input.panNumber;
    if (input.contactPerson !== undefined) doc.contactPerson = input.contactPerson;
    if (input.phone !== undefined) doc.phone = input.phone;
    if (input.email !== undefined) doc.email = input.email;
    if (input.address !== undefined) doc.address = input.address;
    if (input.quotationReferenceNumber !== undefined) doc.quotationReferenceNumber = input.quotationReferenceNumber;
    if (input.quotationDate !== undefined) doc.quotationDate = input.quotationDate;
    if (input.currency !== undefined) doc.currency = input.currency;
    if (input.validUntil !== undefined) doc.validUntil = input.validUntil;
    if (input.deliveryTimelineDays !== undefined) doc.deliveryTimelineDays = input.deliveryTimelineDays;
    if (input.paymentTerms !== undefined) doc.paymentTerms = input.paymentTerms;
    if (input.warranty !== undefined) doc.warranty = input.warranty;
    if (input.quotationRemarks !== undefined) doc.quotationRemarks = input.quotationRemarks;

    if (input.items !== undefined && input.items.length > 0) {
      for (const item of input.items) {
        const exists = await RequirementItem.exists({ _id: item.requirementItem, requirement: doc.requirement });
        if (!exists) {
          throw ApiError.badRequest(`Requirement item ${item.requirementItem} does not belong to this requirement`);
        }
      }

      const { computedItems, totalAmount } = this.computeItemTotals(input.items);

      await QuotationItem.updateMany(
        { quotation: doc._id, isDeleted: false },
        { $set: { isDeleted: true, deletedAt: new Date(), deletedBy: actorId } },
      ).exec();

      await QuotationItem.insertMany(
        computedItems.map((item) => ({
          quotation: doc._id,
          requirementItem: item.requirementItem,
          itemName: item.itemName,
          specification: item.specification ?? null,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: toDecimal128(item.unitPrice),
          discountPercent: item.discountPercent ?? 0,
          taxRate: item.taxRate ?? 0,
          taxAmount: toDecimal128(item.taxAmount),
          totalPrice: toDecimal128(item.totalPrice),
          deliveryDays: item.deliveryDays ?? null,
          createdBy: actorId,
        })),
      );

      doc.totalAmount = toDecimal128(totalAmount);
    } else if (input.totalAmount !== undefined) {
      // No items in this request — items (when present) are always the
      // authoritative source of the total, but Manual Entry's typical
      // Draft has none, so a direct total edit is the only way to fix a
      // typo without being forced into full item-level detail.
      doc.totalAmount = toDecimal128(input.totalAmount);
    }

    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Update, doc._id, actorId, []);
    await this.recordActivity(ActivityAction.Updated, doc._id, actorId, 'updated the quotation details');

    return this.getById(id);
  }

  /**
   * "When creating a quotation, automatically check whether a Vendor already
   * exists using Company Name, GST Number, Email, or Phone." Never throws
   * and never creates anything — a match here is surfaced to the user as
   * "Existing Vendor Found" (`QuotationResponseDto.possibleVendorMatch`) and
   * linking is always an explicit one-click action (`linkVendor`), never
   * automatic.
   */
  private async findPossibleVendorMatch(quotation: {
    companyName: string;
    gstNumber: string | null;
    email: string | null;
    phone: string | null;
  }): Promise<PopulatedRef | null> {
    const orConditions: QueryFilter<IVendor>[] = [];
    if (quotation.gstNumber) {
      orConditions.push({ gstin: quotation.gstNumber });
    }
    if (quotation.email) {
      orConditions.push({ email: quotation.email.toLowerCase() });
    }
    if (quotation.phone) {
      orConditions.push({ mobileNumber: quotation.phone });
    }
    if (quotation.companyName) {
      orConditions.push({ companyName: new RegExp(`^${escapeRegExp(quotation.companyName)}$`, 'i') });
    }
    if (orConditions.length === 0) {
      return null;
    }

    const match = await Vendor.findOne({ isDeleted: false, $or: orConditions })
      .select('_id companyName email')
      .exec();
    return match ? { _id: match._id, companyName: match.companyName, email: match.email } : null;
  }

  // ---- List / detail ------------------------------------------------------

  async list(filters: QuotationListFilters): Promise<QuotationListResponseDto> {
    const filter: QueryFilter<IQuotation> = { isDeleted: false };
    if (filters.requirement) {
      filter.requirement = filters.requirement;
    }
    if (filters.vendor) {
      filter.vendor = filters.vendor;
    }
    if (filters.status) {
      filter.status = filters.status;
    }

    const skip = getSkip(filters.page, filters.limit);
    const sortDirection = filters.sortOrder === 'asc' ? 1 : -1;

    const [docs, totalItems] = await Promise.all([
      Quotation.find(filter)
        .sort({ createdAt: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .populate([REQUIREMENT_POPULATE, VENDOR_POPULATE])
        .exec(),
      Quotation.countDocuments(filter).exec(),
    ]);

    const attachmentCounts = await this.getAttachmentCounts(docs.map((doc) => doc._id));

    return {
      items: (docs as unknown as PopulatedQuotation[]).map((doc) =>
        toSummaryDto(doc, attachmentCounts.get(doc._id.toString()) ?? 0),
      ),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
    };
  }

  /** One aggregation for an entire page of quotations rather than N per-quotation count queries — see `toSummaryDto`'s `attachmentCount`. */
  private async getAttachmentCounts(quotationIds: Types.ObjectId[]): Promise<Map<string, number>> {
    if (quotationIds.length === 0) {
      return new Map();
    }
    const counts = await QuotationAttachment.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { quotation: { $in: quotationIds }, isDeleted: false } },
      { $group: { _id: '$quotation', count: { $sum: 1 } } },
    ]);
    return new Map(counts.map((entry) => [entry._id.toString(), entry.count]));
  }

  async getById(id: string): Promise<QuotationResponseDto> {
    const doc = await Quotation.findOne({ _id: id, isDeleted: false })
      .populate([REQUIREMENT_POPULATE, VENDOR_POPULATE, ...APPROVAL_DIRECTOR_POPULATE])
      .exec();
    if (!doc) {
      throw ApiError.notFound('Quotation not found');
    }

    const [items, attachments] = await Promise.all([
      QuotationItem.find({ quotation: doc._id, isDeleted: false }).exec(),
      QuotationAttachment.find({ quotation: doc._id, isDeleted: false }).exec(),
    ]);
    const populated = doc as unknown as PopulatedQuotation;

    const possibleVendorMatch = doc.vendor
      ? null
      : await this.findPossibleVendorMatch({
          companyName: doc.companyName,
          gstNumber: doc.gstNumber,
          email: doc.email,
          phone: doc.phone,
        });

    return {
      ...toSummaryDto(populated, attachments.length),
      ownerName: doc.ownerName,
      gstNumber: doc.gstNumber,
      panNumber: doc.panNumber,
      contactPerson: doc.contactPerson,
      phone: doc.phone,
      email: doc.email,
      address: doc.address,
      possibleVendorMatch: possibleVendorMatch
        ? { id: possibleVendorMatch._id.toString(), companyName: possibleVendorMatch.companyName ?? '', email: possibleVendorMatch.email ?? '' }
        : null,
      quotationDate: doc.quotationDate,
      validUntil: doc.validUntil,
      paymentTerms: doc.paymentTerms,
      warranty: doc.warranty,
      quotationRemarks: doc.quotationRemarks,
      items: items.map(toItemResponseDto),
      attachments: attachments.flatMap(toAttachmentSummaryFiles),
      approvals: {
        director1: {
          status: doc.approvals.director1?.status ?? ApprovalActionStatus.Pending,
          user: doc.approvals.director1?.user?.toString() ?? null,
          remarks: doc.approvals.director1?.remarks ?? null,
          actionedAt: doc.approvals.director1?.actionedAt ?? null,
        },
        director2: {
          status: doc.approvals.director2?.status ?? ApprovalActionStatus.Pending,
          user: doc.approvals.director2?.user?.toString() ?? null,
          remarks: doc.approvals.director2?.remarks ?? null,
          actionedAt: doc.approvals.director2?.actionedAt ?? null,
        },
        ceo: {
          status: doc.approvals.ceo?.status ?? ApprovalActionStatus.Pending,
          user: doc.approvals.ceo?.user?.toString() ?? null,
          remarks: doc.approvals.ceo?.remarks ?? null,
          actionedAt: doc.approvals.ceo?.actionedAt ?? null,
        },
      },
      approvalProgress: toApprovalProgress(doc),
      pendingApproverIds: doc.pendingApproverIds.map((id) => id.toString()),
      updatedAt: doc.updatedAt,
    };
  }

  /** Every `AuditAction`-driven event on this quotation, rendered as a human-readable timeline — newest first. */
  async getActivity(id: string): Promise<ActivityLogEntryDto[]> {
    const exists = await Quotation.exists({ _id: id, isDeleted: false });
    if (!exists) {
      throw ApiError.notFound('Quotation not found');
    }
    const entries = await ActivityLog.find({ entityType: EntityType.Quotation, entityId: id, isDeleted: false })
      .sort({ createdAt: -1 })
      .exec();
    return entries.map((entry) => ({
      id: entry._id.toString(),
      description: entry.description,
      createdAt: entry.createdAt,
    }));
  }

  // ---- Submit to Director -------------------------------------------------

  /**
   * Resolves *which* directors/CEO must sign off on one quotation, for real
   * — queried against `ApprovalMatrix` (company + branch/department scope,
   * amount range, priority order; most-specific scope wins ties), not the
   * previous "whoever clicks `select`/`finalize` first becomes director1"
   * guesswork. Falls back to every active Director1/Director2 user
   * company-wide when no matrix tier names real directors — the seeded
   * starter tier ships with `director1`/`director2`/`ceo` all `null` until
   * a Super Admin configures them, and this keeps the two-director
   * workflow correct out of the box instead of silently requiring zero
   * approvers. Mirrors `NotificationsService.notifyDirectorsQuotationSubmitted`'s
   * own fallback, for the same reason.
   */
  private async resolveApprovalMatrixSnapshot(
    requirement: Pick<IRequirement, 'company' | 'branch' | 'department'>,
    amount: Types.Decimal128,
  ): Promise<{
    approvalMatrix: Types.ObjectId | null;
    minAmount: Types.Decimal128 | null;
    maxAmount: Types.Decimal128 | null;
    director1: Types.ObjectId | null;
    director2: Types.ObjectId | null;
    ceo: Types.ObjectId | null;
  }> {
    const candidates = await ApprovalMatrix.find({
      company: requirement.company,
      branch: { $in: [null, requirement.branch] },
      department: { $in: [null, requirement.department] },
      status: RecordStatus.Active,
      minAmount: { $lte: amount },
      $or: [{ maxAmount: null }, { maxAmount: { $gte: amount } }],
    }).exec();

    const specificity = (m: (typeof candidates)[number]): number =>
      (m.department ? 2 : 0) + (m.branch ? 1 : 0);
    const best = candidates.sort((a, b) => specificity(b) - specificity(a) || a.priority - b.priority)[0];

    if (best && (best.director1 || best.director2 || best.ceo)) {
      return {
        approvalMatrix: best._id,
        minAmount: best.minAmount,
        maxAmount: best.maxAmount,
        director1: best.director1,
        director2: best.director2,
        ceo: best.ceo,
      };
    }

    const roles = await RoleModel.find({ code: { $in: [RoleConstant.Director1, RoleConstant.Director2] } }).exec();
    const director1Role = roles.find((r) => r.code === RoleConstant.Director1);
    const director2Role = roles.find((r) => r.code === RoleConstant.Director2);
    const users = await User.find({
      role: { $in: roles.map((r) => r._id) },
      isDeleted: false,
      status: RecordStatus.Active,
    })
      .select('role')
      .exec();
    const director1User = director1Role
      ? users.find((u) => u.role.toString() === director1Role._id.toString())
      : undefined;
    const director2User = director2Role
      ? users.find((u) => u.role.toString() === director2Role._id.toString())
      : undefined;

    return {
      approvalMatrix: best?._id ?? null,
      minAmount: best?.minAmount ?? null,
      maxAmount: best?.maxAmount ?? null,
      director1: director1User?._id ?? null,
      director2: director2User?._id ?? null,
      ceo: null,
    };
  }

  /**
   * "Submit all quotations to the Director." Department User responsibility
   * only — bulk-transitions every Draft quotation under this requirement to
   * Submitted in one action ("Submitted to Director"), snapshotting each
   * one's real required approvers (see `resolveApprovalMatrixSnapshot`) so
   * `select`/`finalize` know in advance who must sign off instead of
   * discovering it reactively. From this point on, the decision belongs to
   * whichever Director opens it: `select`/`finalize` are gated by
   * `quotations:select`/`quotations:finalize`, never granted to Department
   * User, so "Department Users must NOT select the winning quotation" is
   * enforced at the permission layer, not here.
   */
  async submitToDirector(actorId: string, requirementId: string): Promise<SubmitQuotationsResponseDto> {
    const requirement = await Requirement.findOne({ _id: requirementId, isDeleted: false }).exec();
    if (!requirement) {
      throw ApiError.notFound('Requirement not found');
    }
    if (requirement.requestedBy.toString() !== actorId) {
      throw ApiError.forbidden('Only the requester can submit quotations for this requirement');
    }

    const draftQuotations = await Quotation.find({
      requirement: requirement._id,
      status: QuotationStatus.Draft,
      isDeleted: false,
    }).exec();
    if (draftQuotations.length === 0) {
      throw ApiError.badRequest('There are no draft quotations to submit for this requirement');
    }

    for (const doc of draftQuotations) {
      const snapshot = await this.resolveApprovalMatrixSnapshot(requirement, doc.totalAmount);
      doc.approvalMatrixSnapshot = { ...snapshot, capturedAt: new Date() };
      doc.pendingApproverIds = [snapshot.director1, snapshot.director2, snapshot.ceo].filter(
        (approverId): approverId is Types.ObjectId => Boolean(approverId),
      );
      doc.status = QuotationStatus.Submitted;
      doc.updatedBy = new Types.ObjectId(actorId);
      await doc.save();

      await this.audit(AuditAction.StatusChange, doc._id, actorId, [
        { field: 'status', oldValue: QuotationStatus.Draft, newValue: QuotationStatus.Submitted },
      ]);
      await this.recordActivity(
        ActivityAction.StatusChanged,
        doc._id,
        actorId,
        'submitted this quotation to the Director',
      );
    }

    this.notificationsService
      .notifyDirectorsQuotationSubmitted(requirement._id.toString(), requirement.title ?? '')
      .catch((err: unknown) => logger.error('Failed to notify directors of quotation submission', { error: err }));

    return { submittedCount: draftQuotations.length };
  }

  // ---- Select / Finalize / vendor linking / portal link ------------------

  /**
   * "When a Director selects one quotation, its status becomes Selected by
   * Director. All other quotations for the same Requirement become Not
   * Selected." Only a quotation already submitted to the Director — or a
   * previously Not Selected sibling, so a Director can change their mind
   * before finalizing — can be selected. Gated by `quotations:select`,
   * granted only to Director
   */
  async select(actorId: string, id: string): Promise<QuotationResponseDto> {
    const doc = await Quotation.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Quotation not found');
    }
    if (doc.status !== QuotationStatus.Submitted && doc.status !== QuotationStatus.NotSelected && doc.status !== QuotationStatus.PendingDirectorApproval) {
      throw ApiError.badRequest('Only a quotation submitted to the Director can be selected');
    }

    const previousStatus = doc.status;

    const siblings = await Quotation.find({
      requirement: doc.requirement,
      _id: { $ne: doc._id },
      status: { $in: [QuotationStatus.Submitted, QuotationStatus.Selected, QuotationStatus.PendingDirectorApproval] },
      isDeleted: false,
    })
      .select('_id status')
      .exec();

    if (siblings.length > 0) {
      await Quotation.updateMany(
        { _id: { $in: siblings.map((sibling) => sibling._id) } },
        { $set: { status: QuotationStatus.NotSelected, updatedBy: actorId } },
      ).exec();

      for (const sibling of siblings) {
        await this.audit(AuditAction.StatusChange, sibling._id, actorId, [
          { field: 'status', oldValue: sibling.status, newValue: QuotationStatus.NotSelected },
        ]);
        await this.recordActivity(
          ActivityAction.StatusChanged,
          sibling._id,
          actorId,
          'marked this quotation as Not Selected',
        );
      }
    }

    // "Selecting" is the Director choosing which vendor's quotation wins —
    // it is not itself an approval decision, and must not silently record
    // one. Actual director sign-off (`approvals.director1`/`director2`)
    // only ever happens in `finalize()` now; conflating the two here was
    // exactly why a single director's tap alone used to satisfy a
    // 2-director approval requirement.  `pendingApproverIds` still gets
    // synced from whatever `submitToDirector` already resolved (or stays
    // empty for pre-existing quotations submitted before that snapshot
    // existed) so the "pending my approval" dashboard query stays correct.
    const snapshot = doc.approvalMatrixSnapshot;
    doc.status = QuotationStatus.Selected;
    doc.pendingApproverIds = [snapshot?.director1, snapshot?.director2, snapshot?.ceo].filter(
      (approverId): approverId is Types.ObjectId => Boolean(approverId),
    );

    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: previousStatus, newValue: doc.status },
    ]);
    await this.recordActivity(ActivityAction.StatusChanged, doc._id, actorId, 'selected this quotation');

    return this.getById(id);
  }

  /**
   * SELECTED/PENDING_DIRECTOR_APPROVAL → FINALIZED — but only once every
   * director/CEO named in `approvalMatrixSnapshot` (set for real at
   * `submitToDirector` time) has individually approved. The first required
   * approver's call records their decision and moves the quotation to
   * PENDING_DIRECTOR_APPROVAL, notifying whoever's still pending; the last
   * one's call is what actually finalizes it. A quotation with no
   * configured approvers at all (legacy data submitted before this
   * snapshot existed) finalizes on the first call, same as the previous
   * unconditional behavior — there's nothing to gate on.
   */
  async finalize(actorId: string, id: string): Promise<QuotationResponseDto> {
    const doc = await Quotation.findOne({ _id: id, isDeleted: false })
      .populate('requirement', 'title requestedBy')
      .exec();
    if (!doc) {
      throw ApiError.notFound('Quotation not found');
    }
    if (doc.status !== QuotationStatus.Selected && doc.status !== QuotationStatus.PendingDirectorApproval) {
      throw ApiError.badRequest('Only the selected or pending approval quotation can be finalized');
    }

    const snapshot = doc.approvalMatrixSnapshot;
    const requiredApprovers: { key: 'director1' | 'director2' | 'ceo'; userId: Types.ObjectId }[] = [];
    if (snapshot?.director1) requiredApprovers.push({ key: 'director1', userId: snapshot.director1 });
    if (snapshot?.director2) requiredApprovers.push({ key: 'director2', userId: snapshot.director2 });
    if (snapshot?.ceo) requiredApprovers.push({ key: 'ceo', userId: snapshot.ceo });

    const matchedApprover = requiredApprovers.find((approver) => approver.userId.toString() === actorId);
    if (requiredApprovers.length > 0 && !matchedApprover) {
      throw ApiError.forbidden('You are not one of the directors assigned to approve this quotation');
    }
    const directorKey = matchedApprover?.key ?? 'director1';

    if (!doc.approvals) {
      doc.approvals = {
        director1: { status: ApprovalActionStatus.Pending, user: null, remarks: null, actionedAt: null },
        director2: { status: ApprovalActionStatus.Pending, user: null, remarks: null, actionedAt: null },
        ceo: { status: ApprovalActionStatus.Pending, user: null, remarks: null, actionedAt: null },
      };
    }

    if (doc.approvals[directorKey]?.status === ApprovalActionStatus.Approved) {
      throw ApiError.badRequest('You have already approved this quotation');
    }

    doc.approvals[directorKey] = {
      status: ApprovalActionStatus.Approved,
      user: new Types.ObjectId(actorId),
      remarks: null,
      actionedAt: new Date(),
    };

    const stillPending = requiredApprovers.filter(
      (approver) => doc.approvals[approver.key]?.status !== ApprovalActionStatus.Approved,
    );
    const isFullyApproved = stillPending.length === 0;

    const previousStatus = doc.status;
    doc.status = isFullyApproved ? QuotationStatus.Finalized : QuotationStatus.PendingDirectorApproval;
    doc.pendingApproverIds = stillPending.map((approver) => approver.userId);
    if (isFullyApproved) {
      doc.finalApprovalStatus = ApprovalActionStatus.Approved;
    }
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.StatusChange, doc._id, actorId, [
      { field: 'status', oldValue: previousStatus, newValue: doc.status },
    ]);
    await this.recordActivity(
      ActivityAction.StatusChanged,
      doc._id,
      actorId,
      isFullyApproved ? 'finalized this quotation' : `approved this quotation (${directorKey})`,
    );

    const requirement = doc.requirement as unknown as PopulatedRef;
    if (isFullyApproved) {
      if (requirement.requestedBy) {
        try {
          await this.notificationsService.notifyAccountsAndPaymentsOfFinalizedQuotation(
            doc._id.toString(),
            doc.companyName,
          );
          await this.notificationsService.notifyQuotationApproved(
            requirement.requestedBy.toString(),
            doc._id.toString(),
            requirement.title ?? '',
            doc.quotationReferenceNumber ?? undefined,
          );
        } catch (error) {
          logger.error('Failed to send finalized notification', { quotationId: id, error });
        }
      }
    } else {
      const approverUser = await User.findById(actorId).select('firstName lastName').exec();
      const approverName = approverUser ? `${approverUser.firstName} ${approverUser.lastName}`.trim() : 'A director';
      for (const pending of stillPending) {
        try {
          await this.notificationsService.notifyDirectorApprovalPending(
            pending.userId.toString(),
            doc._id.toString(),
            requirement.title ?? '',
            approverName,
          );
        } catch (error) {
          logger.error('Failed to notify pending director', { quotationId: id, error });
        }
      }
    }

    return this.getById(id);
  }

  /**
   * Links (or re-links) a Vendor Master record onto an already-created
   * quotation — "Allow the user to link the quotation to that Vendor with
   * one click," usable both right after the "Existing Vendor Found" match
   * and later, before generating a portal link. Never overwrites company
   * details the quotation already has of its own (typed or AI-extracted),
   * only backfills whatever is still blank.
   */
  async linkVendor(actorId: string, id: string, input: LinkVendorInput): Promise<QuotationResponseDto> {
    const doc = await Quotation.findOne({ _id: id, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Quotation not found');
    }
    const vendor = await Vendor.findOne({ _id: input.vendorId, isDeleted: false }).exec();
    if (!vendor) {
      throw ApiError.notFound('Vendor not found');
    }

    doc.vendor = vendor._id;
    doc.gstNumber = doc.gstNumber ?? vendor.gstin;
    doc.panNumber = doc.panNumber ?? vendor.pan;
    doc.contactPerson = doc.contactPerson ?? vendor.contactPerson;
    doc.phone = doc.phone ?? vendor.mobileNumber;
    doc.email = doc.email ?? vendor.email;
    doc.address = doc.address ?? vendor.address;
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Update, doc._id, actorId, [
      { field: 'vendor', oldValue: null, newValue: vendor._id.toString() },
    ]);
    await this.recordActivity(ActivityAction.Updated, doc._id, actorId, `linked vendor ${vendor.companyName}`);

    return this.getById(id);
  }

  /**
   * Accounts-only transport endpoint. It deliberately refuses every state
   * other than FINALIZED: a Director finalization exposes work to Accounts,
   * but never creates a vendor invite by itself.
   */
  async generateVendorLink(
    actorId: string,
    id: string,
    input: GenerateVendorLinkInput,
  ): Promise<{ portalUrl: string; tokenExpiresAt: Date }> {
    const quotation = await Quotation.findOne({ _id: id, isDeleted: false }).exec();
    if (!quotation) throw ApiError.notFound('Quotation not found');
    if (
      quotation.status !== QuotationStatus.Finalized &&
      quotation.status !== QuotationStatus.Approved &&
      quotation.status !== QuotationStatus.Selected
    ) {
      throw ApiError.badRequest('Vendor links can only be generated for finalized or approved quotations');
    }
    if (input.type === 'UPDATE' && !quotation.vendor && !input?.vendorId) {
      throw ApiError.badRequest('Vendor link cannot be generated before an existing vendor is specified for an update');
    }

    let vendorId: Types.ObjectId | null = quotation.vendor ? new Types.ObjectId(quotation.vendor.toString()) : null;
    if (input.type === 'UPDATE') {
      const requestedVendorId = input.vendorId ?? quotation.vendor?.toString();
      if (!requestedVendorId) throw ApiError.badRequest('An existing vendor is required for an update link');
      const vendor = await Vendor.findOne({ _id: requestedVendorId, isDeleted: false }).exec();
      if (!vendor) throw ApiError.notFound('Vendor not found');
      vendorId = vendor._id;
      if (!quotation.vendor || quotation.vendor.toString() !== vendor._id.toString()) {
        quotation.vendor = vendor._id;
        quotation.updatedBy = new Types.ObjectId(actorId);
        await quotation.save();
      }
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await VendorOnboardingToken.create({
      tokenHash: hashToken(rawToken),
      vendor: vendorId,
      requirement: quotation.requirement,
      quotation: quotation._id,
      type: input.type === 'UPDATE' ? OnboardingTokenType.Update : OnboardingTokenType.Onboarding,
      expiresAt,
      issuedBy: actorId,
    });
    logger.debug('Vendor registration link generated', {
      tokenFingerprint: `${rawToken.slice(0, 6)}…${rawToken.slice(-4)}`,
      tokenHash: hashToken(rawToken).slice(0, 12),
      quotationId: quotation._id.toString(),
      expiresAt,
      used: false,
      revokedAt: null,
    });
    await this.recordActivity(
      ActivityAction.StatusChanged,
      quotation._id,
      actorId,
      `generated a ${input.type === 'UPDATE' ? 'vendor update' : 'vendor onboarding'} link`,
    );
    return { portalUrl: `${env.CLIENT_URL}/vendor-portal/${rawToken}`, tokenExpiresAt: expiresAt };
  }

  // ---- Approve / reject (see class doc comment re: simplified routing) --

  async approve(actorId: string, id: string): Promise<QuotationResponseDto> {
    const doc = await Quotation.findOne({ _id: id, isDeleted: false })
      .populate('requirement', 'title requestedBy')
      .exec();
    if (!doc) {
      throw ApiError.notFound('Quotation not found');
    }

    const { director1, director2 } = doc.approvalMatrixSnapshot ?? {};
    let directorKey: 'director1' | 'director2' = 'director1';
    if (director1 && director1.toString() === actorId) {
      directorKey = 'director1';
    } else if (director2 && director2.toString() === actorId) {
      directorKey = 'director2';
    } else if (doc.approvals?.director1?.status === ApprovalActionStatus.Approved) {
      directorKey = 'director2';
    } else {
      directorKey = 'director1';
    }

    if (!doc.approvals) {
      doc.approvals = {
        director1: { status: ApprovalActionStatus.Pending, user: null, remarks: null, actionedAt: null },
        director2: { status: ApprovalActionStatus.Pending, user: null, remarks: null, actionedAt: null },
        ceo: { status: ApprovalActionStatus.Pending, user: null, remarks: null, actionedAt: null },
      };
    }

    doc.approvals[directorKey] = {
      status: ApprovalActionStatus.Approved,
      user: new Types.ObjectId(actorId),
      remarks: null,
      actionedAt: new Date(),
    };

    if (directorKey === 'director1' && !doc.approvalMatrixSnapshot.director1) {
      doc.approvalMatrixSnapshot.director1 = new Types.ObjectId(actorId);
    } else if (directorKey === 'director2' && !doc.approvalMatrixSnapshot.director2) {
      doc.approvalMatrixSnapshot.director2 = new Types.ObjectId(actorId);
    }

    const isDir1Approved = doc.approvals.director1?.status === ApprovalActionStatus.Approved;
    const isDir2Approved = doc.approvals.director2?.status === ApprovalActionStatus.Approved;
    const hasDirector2 = Boolean(doc.approvalMatrixSnapshot?.director2);

    if (!isDir1Approved || (hasDirector2 && !isDir2Approved)) {
      doc.status = QuotationStatus.PendingDirectorApproval;
      doc.pendingApproverIds = doc.approvalMatrixSnapshot?.director2 ? [doc.approvalMatrixSnapshot.director2] : [];
    } else {
      doc.status = hasDirector2 ? QuotationStatus.Selected : QuotationStatus.Approved;
      doc.finalApprovalStatus = ApprovalActionStatus.Approved;
      doc.pendingApproverIds = [];
    }

    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Approve, doc._id, actorId, []);
    await this.recordActivity(ActivityAction.StatusChanged, doc._id, actorId, 'approved this quotation');

    if (doc.status === QuotationStatus.Selected) {
      const requirement = doc.requirement as unknown as PopulatedRef;
      if (requirement.requestedBy) {
        try {
          await this.notificationsService.notifyQuotationApproved(
            requirement.requestedBy.toString(),
            doc._id.toString(),
            requirement.title ?? '',
          );
        } catch (error) {
          logger.error('Failed to send "quotation approved" notification', { quotationId: id, error });
        }
      }
    }

    return this.getById(id);
  }

  async reject(actorId: string, id: string, input: RejectQuotationInput): Promise<QuotationResponseDto> {
    const doc = await Quotation.findOne({ _id: id, isDeleted: false })
      .populate('requirement', 'title requestedBy')
      .exec();
    if (!doc) {
      throw ApiError.notFound('Quotation not found');
    }

    const { director1, director2 } = doc.approvalMatrixSnapshot;
    
    let directorKey: 'director1' | 'director2' | null = null;
    if (director1 && director1.toString() === actorId) directorKey = 'director1';
    else if (director2 && director2.toString() === actorId) directorKey = 'director2';

    if (directorKey) {
      doc.approvals[directorKey] = {
        status: ApprovalActionStatus.Rejected,
        user: new Types.ObjectId(actorId),
        remarks: input.remarks,
        actionedAt: new Date(),
      };
    }

    doc.status = QuotationStatus.Rejected;
    doc.finalApprovalStatus = ApprovalActionStatus.Rejected;
    doc.pendingApproverIds = [];
    doc.updatedBy = new Types.ObjectId(actorId);
    await doc.save();

    await this.audit(AuditAction.Reject, doc._id, actorId, [
      { field: 'status', oldValue: QuotationStatus.PendingDirectorApproval, newValue: QuotationStatus.Rejected },
    ]);
    await this.recordActivity(ActivityAction.StatusChanged, doc._id, actorId, 'rejected this quotation');

    const requirement = doc.requirement as unknown as PopulatedRef;
    if (requirement.requestedBy) {
      try {
        await this.notificationsService.notifyQuotationRejected(
          requirement.requestedBy.toString(),
          doc._id.toString(),
          requirement.title ?? '',
        );
      } catch (error) {
        logger.error('Failed to send "quotation rejected" notification', { quotationId: id, error });
      }
    }

    return this.getById(id);
  }

  // ---- File download passthrough (see attachment.service.ts) ------------

  async getFileForDownload(attachmentId: string, fileId: string) {
    return this.attachmentService.getFileForDownload(attachmentId, fileId);
  }

  private async audit(
    action: AuditAction,
    entityId: Types.ObjectId,
    actorId: string,
    changes: { field: string; oldValue: unknown; newValue: unknown }[],
  ): Promise<void> {
    await AuditLog.create({
      entityType: EntityType.Quotation,
      entityId,
      action,
      changes,
      performedBy: actorId,
      status: LogStatus.Success,
    });
  }

  /**
   * The human-readable counterpart to `audit` — see `ActivityLog`'s own doc
   * comment ("see AuditLog for the field-level forensic trail instead").
   * `description` is pre-rendered here (name resolved once, at write time)
   * so the Activity Timeline never needs a populate on read and never
   * breaks if the actor's name changes later. Never throws — a failure to
   * record a timeline entry must not fail the action it's describing.
   */
  private async recordActivity(
    action: ActivityAction,
    quotationId: Types.ObjectId,
    actorId: string,
    suffix: string,
  ): Promise<void> {
    try {
      const actor = await User.findById(actorId).select('firstName lastName').exec();
      const name = actor ? `${actor.firstName} ${actor.lastName}` : 'Someone';
      await ActivityLog.create({
        entityType: EntityType.Quotation,
        entityId: quotationId,
        action,
        description: `${name} ${suffix}`,
        performedBy: actorId,
        status: LogStatus.Success,
      });
    } catch (error) {
      logger.error('Failed to record quotation activity', { quotationId: quotationId.toString(), error });
    }
  }
}
