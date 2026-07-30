import { hashToken } from '@shared/security';
import { AuditAction, AuditLog, Counter, CounterKey, EntityType, LogStatus } from '@shared/database';
import { ApiError } from '@shared/responses';
import { formatVendorCode } from './vendors.constants';
import { Vendor, VendorConstitution, VendorStatus, type IVendor } from './vendors.model';
import { VendorDocument, VendorDocumentType, VendorDocumentVerificationStatus } from './vendor-document.model';
import { VendorOnboardingToken, OnboardingTokenStatus, OnboardingTokenType } from './vendor-onboarding.model';
import { NotificationsService } from '@modules/notifications/notifications.service';
import { NotificationPriority, NotificationType } from '@modules/notifications/notifications.model';
import { User } from '@modules/users';
import { Role as RoleModel } from '@modules/auth';
import { Role as RoleConstant } from '@shared/constants';
import { Requirement } from '@modules/requirements';
import { logger } from '@shared/logger';

/** Express normally decodes route parameters, but web links can still arrive
 * percent-encoded. Keep one identical normalisation path for GET and POST. */
function normalizePortalToken(rawToken: string): string {
  try {
    return decodeURIComponent(rawToken).trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  } catch {
    return rawToken.trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  }
}

/** Never write a usable onboarding bearer token to logs. */
function tokenFingerprint(rawToken: string): string {
  const hash = hashToken(rawToken);
  return `${rawToken.slice(0, 6)}…${rawToken.slice(-4)} (${hash.slice(0, 12)})`;
}

export interface VendorPortalTokenInfo {
  valid: boolean;
  status: 'VALID' | 'USED' | 'EXPIRED' | 'REVOKED' | 'INVALID';
  message?: string;
  type: OnboardingTokenType;
  expiresAt: Date;
  submittedAt?: Date | null;
  registrationId?: string | null;
  requirementName?: string | null;
  companyName?: string | null;
  vendorDetails?: Partial<IVendor> | null;
}

export interface VendorPortalSubmitPayload {
  companyName: string;
  ownerName: string;
  legalName?: string;
  gstin?: string;
  pan: string;
  msmeNumber?: string;
  cin?: string;
  /**
   * "Vendor Constitution / Type" on the onboarding form — the vendor's
   * legal structure (Company/Partnership/Proprietorship/Individual), not
   * `Vendor.vendorType`'s supply-role classification (Manufacturer/
   * Distributor/etc). Kept as `constitutionType` end-to-end (mobile form
   * field name included) specifically so it's never confused with, or
   * blindly cast into, that unrelated enum again.
   */
  constitutionType?: string;
  address: string;
  state: string;
  city: string;
  pincode: string;
  contactPerson: string;
  mobileNumber: string;
  alternateMobile?: string;
  email: string;
  alternateEmail?: string;
  website?: string;
  accountHolderName: string;
  bankName: string;
  bankBranchName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  ifscCode: string;
  upiId?: string;
  declarationAccepted: boolean;
  digitalSignature: string;
}

export class VendorPortalService {
  private readonly notificationsService = new NotificationsService();

  async validateToken(rawToken: string): Promise<VendorPortalTokenInfo> {
    const cleanToken = normalizePortalToken(rawToken || '');
    const hashed = hashToken(cleanToken);
    const tokenDoc = await VendorOnboardingToken.findOne({ tokenHash: hashed }).exec();

    logger.debug('Vendor portal token validation', {
      incomingToken: tokenFingerprint(cleanToken),
      databaseToken: tokenDoc?.tokenHash.slice(0, 12) ?? null,
      tokenFound: Boolean(tokenDoc),
    });

    if (!tokenDoc) {
      return {
        valid: false,
        status: 'INVALID',
        message: 'This registration link is no longer valid. Please contact the organization.',
        type: OnboardingTokenType.Onboarding,
        expiresAt: new Date(0),
      };
    }

    const isRevoked = tokenDoc.status === OnboardingTokenStatus.Revoked || Boolean(tokenDoc.revokedAt);
    logger.debug('Vendor portal token checks', {
      expiryCheck: tokenDoc.expiresAt > new Date(),
      usedCheck: tokenDoc.isUsed || tokenDoc.status === OnboardingTokenStatus.Used,
      revokedCheck: isRevoked,
      expiresAt: tokenDoc.expiresAt,
    });

    if (isRevoked) {
      return {
        valid: false,
        status: 'REVOKED',
        message: 'This registration link is no longer valid. Please contact the organization.',
        type: tokenDoc.type,
        expiresAt: tokenDoc.expiresAt,
      };
    }

    if (tokenDoc.expiresAt < new Date() || tokenDoc.status === OnboardingTokenStatus.Expired) {
      return {
        valid: false,
        status: 'EXPIRED',
        message: 'This registration link has expired. Please contact the organization to receive a new registration link.',
        type: tokenDoc.type,
        expiresAt: tokenDoc.expiresAt,
      };
    }

    if (tokenDoc.isUsed || tokenDoc.status === OnboardingTokenStatus.Used) {
      let vendor: IVendor | null = null;
      if (tokenDoc.vendor) {
        vendor = await Vendor.findById(tokenDoc.vendor).exec();
      }
      if (!vendor) {
        vendor = await Vendor.findOne({ onboardedVia: tokenDoc._id }).exec();
      }

      return {
        valid: false,
        status: 'USED',
        message: 'Your registration has already been submitted successfully.',
        submittedAt: vendor?.updatedAt || tokenDoc.updatedAt || new Date(),
        registrationId: vendor?.vendorCode || 'ONBOARDING_SUBMITTED',
        companyName: vendor?.companyName || null,
        type: tokenDoc.type,
        expiresAt: tokenDoc.expiresAt,
      };
    }

    let requirementName: string | null = null;
    if (tokenDoc.requirement) {
      const req = await Requirement.findById(tokenDoc.requirement).select('title').exec();
      if (req) requirementName = req.title;
    }

    let vendorDetails: Partial<IVendor> | null = null;
    if (tokenDoc.vendor) {
      const v = await Vendor.findById(tokenDoc.vendor).exec();
      if (v) {
        vendorDetails = {
          companyName: v.companyName,
          ownerName: v.ownerName,
          legalName: v.legalName,
          gstin: v.gstin,
          pan: v.pan,
          msmeNumber: v.msmeNumber,
          cin: v.cin,
          vendorType: v.vendorType,
          constitutionType: v.constitutionType,
          contactPerson: v.contactPerson,
          mobileNumber: v.mobileNumber,
          alternateMobile: v.alternateMobile,
          email: v.email,
          alternateEmail: v.alternateEmail,
          website: v.website,
          address: v.address,
          state: v.state,
          city: v.city,
          pincode: v.pincode,
          accountHolderName: v.accountHolderName,
          bankName: v.bankName,
          bankBranchName: v.bankBranchName,
          accountNumber: v.accountNumber,
          ifscCode: v.ifscCode,
          upiId: v.upiId,
        };
      }
    }

    // Log audit action: "Vendor Opened Link"
    await AuditLog.create({
      entityType: EntityType.Vendor,
      entityId: tokenDoc.vendor ?? tokenDoc._id,
      action: AuditAction.Update,
      changes: [{ field: 'linkOpenedAt', oldValue: null, newValue: new Date() }],
      // A public vendor has no authenticated User ObjectId. Record the
      // actor in the role-code field and keep the nullable user reference
      // null so opening a valid link never fails its response audit.
      performedBy: null,
      performedByRoleCode: 'VENDOR_PORTAL',
      status: LogStatus.Success,
    });

    logger.debug('Vendor portal token validation result', { valid: true, status: 'VALID' });
    return {
      valid: true,
      status: 'VALID',
      type: tokenDoc.type,
      expiresAt: tokenDoc.expiresAt,
      requirementName,
      companyName: vendorDetails?.companyName ?? null,
      vendorDetails,
    };
  }

  async submitOnboarding(
    rawToken: string,
    payload: VendorPortalSubmitPayload,
    uploadedFiles: Array<{ fieldname: string; filename: string; originalname: string; path: string; size: number; mimetype: string }>,
  ): Promise<{ success: boolean; vendorCode: string; message: string }> {
    if (payload.accountNumber !== payload.confirmAccountNumber) {
      throw ApiError.badRequest('Account Number and Confirm Account Number do not match');
    }

    if (!payload.declarationAccepted) {
      throw ApiError.badRequest('You must accept the terms & declaration before submitting');
    }

    const cleanToken = normalizePortalToken(rawToken || '');
    const hashed = hashToken(cleanToken);
    const tokenDoc = await VendorOnboardingToken.findOne({ tokenHash: hashed }).exec();

    logger.debug('Vendor portal submission token validation', {
      incomingToken: tokenFingerprint(cleanToken),
      databaseToken: tokenDoc?.tokenHash.slice(0, 12) ?? null,
      tokenFound: Boolean(tokenDoc),
      expiryCheck: tokenDoc ? tokenDoc.expiresAt > new Date() : false,
      usedCheck: tokenDoc ? tokenDoc.isUsed || tokenDoc.status === OnboardingTokenStatus.Used : false,
      revokedCheck: tokenDoc ? tokenDoc.status === OnboardingTokenStatus.Revoked || Boolean(tokenDoc.revokedAt) : false,
    });

    if (!tokenDoc) {
      throw ApiError.notFound('Invalid or expired onboarding link');
    }

    if (
      tokenDoc.status !== OnboardingTokenStatus.Active ||
      tokenDoc.isUsed ||
      tokenDoc.expiresAt < new Date() ||
      tokenDoc.revokedAt
    ) {
      throw ApiError.badRequest('This onboarding link is no longer active or has expired');
    }

    let vendor: IVendor | null = null;
    if (tokenDoc.vendor) {
      vendor = await Vendor.findById(tokenDoc.vendor).exec();
    }

    let vendorCode = vendor?.vendorCode;
    if (!vendor) {
      const seq = await Counter.getNextSequence(CounterKey.Vendor);
      vendorCode = formatVendorCode(seq);
      vendor = new Vendor({
        vendorCode,
        createdBy: tokenDoc.issuedBy,
      });
    }

    if (payload.constitutionType && !Object.values(VendorConstitution).includes(payload.constitutionType as VendorConstitution)) {
      throw ApiError.badRequest(`Invalid vendor constitution type: ${payload.constitutionType}`);
    }

    // Update Vendor fields
    vendor.companyName = payload.companyName.trim();
    vendor.legalName = payload.legalName?.trim() || payload.companyName.trim();
    vendor.ownerName = payload.ownerName.trim();
    vendor.gstin = payload.gstin?.trim().toUpperCase() || null;
    vendor.pan = payload.pan.trim().toUpperCase();
    vendor.msmeNumber = payload.msmeNumber?.trim() || null;
    vendor.cin = payload.cin?.trim().toUpperCase() || null;
    vendor.constitutionType = (payload.constitutionType as VendorConstitution | undefined) ?? null;
    vendor.contactPerson = payload.contactPerson.trim();
    vendor.mobileNumber = payload.mobileNumber.trim();
    vendor.alternateMobile = payload.alternateMobile?.trim() || null;
    vendor.email = payload.email.trim().toLowerCase();
    vendor.alternateEmail = payload.alternateEmail?.trim().toLowerCase() || null;
    vendor.website = payload.website?.trim() || null;
    vendor.address = payload.address.trim();
    vendor.state = payload.state.trim();
    vendor.city = payload.city.trim();
    vendor.pincode = payload.pincode.trim();
    vendor.accountHolderName = payload.accountHolderName.trim();
    vendor.bankName = payload.bankName.trim();
    vendor.bankBranchName = payload.bankBranchName.trim();
    vendor.accountNumber = payload.accountNumber.trim();
    vendor.ifscCode = payload.ifscCode.trim().toUpperCase();
    vendor.upiId = payload.upiId?.trim() || null;
    vendor.declarationAccepted = true;
    vendor.digitalSignature = payload.digitalSignature.trim();
    vendor.status = VendorStatus.OnboardingSubmitted;
    vendor.onboardedVia = tokenDoc._id;

    await vendor.save();

    // Store Uploaded Documents
    for (const file of uploadedFiles) {
      let docType = VendorDocumentType.Other;
      if (file.fieldname === 'gstCertificate') docType = VendorDocumentType.GstCertificate;
      else if (file.fieldname === 'panCard') docType = VendorDocumentType.PanCard;
      else if (file.fieldname === 'msmeCertificate') docType = VendorDocumentType.MsmeCertificate;
      else if (file.fieldname === 'companyRegistration') docType = VendorDocumentType.Other;
      else if (file.fieldname === 'cancelledCheque') docType = VendorDocumentType.CancelledCheque;

      await VendorDocument.create({
        vendor: vendor._id,
        documentType: docType,
        fileName: file.originalname,
        filePath: file.path,
        fileSizeBytes: file.size,
        mimeType: file.mimetype,
        verificationStatus: VendorDocumentVerificationStatus.Pending,
        uploadedBy: tokenDoc.issuedBy,
      });
    }

    // Mark Token as Used
    tokenDoc.isUsed = true;
    tokenDoc.status = OnboardingTokenStatus.Used;
    await tokenDoc.save();
    logger.debug('Vendor portal token validation result', {
      valid: false,
      status: 'USED',
      token: tokenFingerprint(cleanToken),
    });

    // Audit Log: Vendor Submitted Form
    await AuditLog.create({
      entityType: EntityType.Vendor,
      entityId: vendor._id,
      action: AuditAction.Update,
      changes: [{ field: 'status', oldValue: VendorStatus.OnboardingPending, newValue: VendorStatus.OnboardingSubmitted }],
      performedBy: null,
      performedByRoleCode: 'VENDOR_PORTAL',
      status: LogStatus.Success,
    });

    // Send Notifications
    // 1. To Department User who raised requirement
    if (tokenDoc.issuedBy) {
      await this.notificationsService.notify({
        userId: tokenDoc.issuedBy.toString(),
        type: NotificationType.VendorSubmitted,
        templateData: { vendorName: vendor.companyName },
        entityType: EntityType.Vendor,
        entityId: vendor._id,
        priority: NotificationPriority.High,
        metadata: { vendorId: vendor._id.toString(), vendorName: vendor.companyName, vendorCode: vendor.vendorCode },
      }).catch((err) => console.error('Failed to send vendor submitted notification to issuer', err));
    }

    // 2. To Accounts Department Users
    const accountsRole = await RoleModel.findOne({ code: RoleConstant.AccountsDepartment }).exec();
    if (accountsRole) {
      const accountsUsers = await User.find({ role: accountsRole._id, isDeleted: false }).select('_id').exec();
      for (const u of accountsUsers) {
        await this.notificationsService.notify({
          userId: u._id.toString(),
          type: NotificationType.VendorPendingVerification,
          templateData: { vendorName: vendor.companyName },
          entityType: EntityType.Vendor,
          entityId: vendor._id,
          priority: NotificationPriority.High,
          metadata: { vendorId: vendor._id.toString(), vendorName: vendor.companyName, vendorCode: vendor.vendorCode },
        }).catch((err) => console.error('Failed to send vendor notification to accounts', err));
      }
    }

    return {
      success: true,
      vendorCode: vendor.vendorCode,
      message: 'Onboarding application submitted successfully! Accounts will verify your details.',
    };
  }
}
