import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';
import { ZERO_DECIMAL128 } from '@shared/helpers';



/**
 * Permanent vendor master record.
 * Vendors are onboarded via secure links and do not have a portal login.
 */
export enum VendorStatus {
  New = 'NEW',
  OnboardingPending = 'ONBOARDING_PENDING',
  OnboardingSubmitted = 'ONBOARDING_SUBMITTED',
  UnderReview = 'UNDER_REVIEW',
  Active = 'ACTIVE',
  Rejected = 'REJECTED',
  Blocked = 'BLOCKED',
}

export enum VendorType {
  Manufacturer = 'MANUFACTURER',
  Distributor = 'DISTRIBUTOR',
  ServiceProvider = 'SERVICE_PROVIDER',
  Contractor = 'CONTRACTOR',
  Retailer = 'RETAILER',
  Other = 'OTHER',
}

/**
 * "Constitution of Business" — the vendor's legal structure (a standard
 * Indian vendor-KYC field, distinct from `VendorType`'s supply-role
 * classification). Self-declared by the vendor on the Vendor Portal
 * onboarding form ("Vendor Constitution / Type").
 */
export enum VendorConstitution {
  Company = 'COMPANY',
  Partnership = 'PARTNERSHIP',
  Proprietorship = 'PROPRIETORSHIP',
  Individual = 'INDIVIDUAL',
}

export interface IVendor extends Document, IBaseDocument {
  vendorCode: string;
  companyName: string;
  legalName: string;
  gstin: string | null;
  pan: string | null;
  msmeNumber: string | null;
  cin: string | null;
  category: string[];
  vendorType: VendorType;
  constitutionType: VendorConstitution | null;
  contactPerson: string;
  mobileNumber: string;
  alternateMobile: string | null;
  email: string;
  alternateEmail: string | null;
  website: string | null;
  // Flat address fields (not the shared `address` sub-schema Company/Branch
  // use) — matches this entity's field brief exactly, which enumerates
  // Address/City/District/State/Country/Pincode as independent fields.
  address: string;
  city: string;
  district: string | null;
  state: string;
  country: string;
  pincode: string;
  bankName: string | null;
  bankBranchName: string | null;
  accountHolderName: string | null;
  /** Never queried by default (`select: false`) — sensitive financial data. */
  accountNumber: string | null;
  ifscCode: string | null;
  upiId: string | null;
  paymentTerms: string | null;
  currency: string;
  status: VendorStatus;
  blacklistReason: string | null;
  approvedBy: Types.ObjectId | null;
  approvedDate: Date | null;
  lastTransactionDate: Date | null;
  totalPurchaseAmount: Types.Decimal128;
  /** Free-form relationship notes — distinct from the base `remarks` field, which is for administrative/audit annotation. */
  notes: string | null;
  onboardedVia: Types.ObjectId | null;
  /** Owner/proprietor name, collected at Vendor Onboarding — distinct from `contactPerson`. */
  ownerName: string | null;
  declarationAccepted: boolean;
  digitalSignature: string | null;
  rejectionReason: string | null;
  requestedChangesRemarks: string | null;
}

const vendorSchema = new Schema<IVendor>({
  ...baseSchemaFields,
  vendorCode: { type: String, required: true, trim: true, uppercase: true, unique: true },
  companyName: { type: String, required: true, trim: true, maxlength: 200 },
  legalName: { type: String, required: true, trim: true, maxlength: 200 },
  // No `default: null` — the `unique, sparse` index below only excludes a
  // path that's genuinely absent, not one explicitly set to `null` (which
  // Mongoose would otherwise write for every vendor via the default). With
  // a default, at most one vendor without a GSTIN could ever exist system-
  // wide; leaving the path unset when not provided lets any number of
  // GSTIN-less vendors coexist, same as `email`'s own sparse index.
  gstin: {
    type: String,
    trim: true,
    uppercase: true,
    match: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  },
  pan: {
    type: String,
    trim: true,
    uppercase: true,
    default: null,
    match: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
  },
  msmeNumber: { type: String, trim: true, default: null },
  cin: { type: String, trim: true, uppercase: true, default: null },
  category: { type: [String], default: [] },
  vendorType: {
    type: String,
    enum: Object.values(VendorType),
    required: true,
    default: VendorType.Other,
  },
  constitutionType: {
    type: String,
    enum: Object.values(VendorConstitution),
    default: null,
  },
  contactPerson: { type: String, required: true, trim: true },
  mobileNumber: { type: String, required: true, trim: true, match: /^[0-9]{10}$/ },
  alternateMobile: { type: String, trim: true, default: null, match: /^[0-9]{10}$/ },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  alternateEmail: { type: String, trim: true, lowercase: true, default: null },
  website: { type: String, trim: true, default: null },
  address: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  district: { type: String, trim: true, default: null },
  state: { type: String, required: true, trim: true },
  country: { type: String, required: true, trim: true, default: 'India' },
  pincode: { type: String, required: true, trim: true, match: /^[0-9]{6}$/ },
  bankName: { type: String, trim: true, default: null },
  bankBranchName: { type: String, trim: true, default: null },
  accountHolderName: { type: String, trim: true, default: null },
  accountNumber: { type: String, trim: true, default: null, select: false },
  ifscCode: {
    type: String,
    trim: true,
    uppercase: true,
    default: null,
    match: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  },
  upiId: { type: String, trim: true, default: null },
  paymentTerms: { type: String, trim: true, default: null },
  currency: { type: String, required: true, default: 'INR' },
  status: {
    type: String,
    enum: Object.values(VendorStatus),
    default: VendorStatus.New,
    required: true,
  },
  blacklistReason: { type: String, trim: true, default: null },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  approvedDate: { type: Date, default: null },
  lastTransactionDate: { type: Date, default: null },
  totalPurchaseAmount: { type: Schema.Types.Decimal128, default: ZERO_DECIMAL128 },
  notes: { type: String, trim: true, maxlength: 2000, default: null },
  onboardedVia: { type: Schema.Types.ObjectId, ref: 'VendorOnboardingToken', default: null },
  ownerName: { type: String, trim: true, maxlength: 200, default: null },
  declarationAccepted: { type: Boolean, default: false },
  digitalSignature: { type: String, trim: true, default: null },
  rejectionReason: { type: String, trim: true, default: null },
  requestedChangesRemarks: { type: String, trim: true, default: null },
});

applyBaseSchema(vendorSchema);

vendorSchema.pre('validate', function checkBlacklistReason() {
  if (this.status === VendorStatus.Blocked && !this.blacklistReason) {
    this.invalidate('blacklistReason', 'blacklistReason is required when status is BLOCKED');
  }
});

vendorSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const sanitized = ret as unknown as Record<string, unknown>;
    delete sanitized['accountNumber'];
    return ret;
  },
});

vendorSchema.index({ gstin: 1 }, { unique: true, sparse: true });
vendorSchema.index({ pan: 1 });
vendorSchema.index({ email: 1 }, { unique: true, sparse: true });
vendorSchema.index({ companyName: 'text' });
vendorSchema.index({ status: 1, isDeleted: 1 });

export const Vendor = getModel<IVendor>('Vendor', vendorSchema);
