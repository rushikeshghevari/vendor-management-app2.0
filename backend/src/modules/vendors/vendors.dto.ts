import type { PaginationMeta } from '@shared/helpers';
import type { VendorDocumentType, VendorDocumentVerificationStatus } from './vendor-document.model';
import type { VendorConstitution, VendorStatus, VendorType } from './vendors.model';

/**
 * Vendors module — Data Transfer Objects.
 */
export interface VendorSummaryDto {
  id: string;
  vendorCode: string;
  companyName: string;
  email: string;
  mobileNumber: string;
  vendorType: VendorType;
  category: string[];
  status: VendorStatus;
}

export interface VendorDocumentDto {
  id: string;
  documentType: VendorDocumentType;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  expiryDate: Date | null;
  verificationStatus: VendorDocumentVerificationStatus;
  verificationRemarks: string | null;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
}

export interface VendorDetailDto extends VendorSummaryDto {
  legalName: string;
  constitutionType: VendorConstitution | null;
  gstin: string | null;
  pan: string | null;
  msmeNumber: string | null;
  contactPerson: string;
  alternateMobile: string | null;
  alternateEmail: string | null;
  website: string | null;
  address: string;
  city: string;
  district: string | null;
  state: string;
  country: string;
  pincode: string;
  bankName: string | null;
  bankBranchName: string | null;
  accountHolderName: string | null;
  ifscCode: string | null;
  upiId: string | null;
  paymentTerms: string | null;
  currency: string;
  blacklistReason: string | null;
  approvedBy: string | null;
  approvedDate: Date | null;
  totalPurchaseAmount: number;
  notes: string | null;
  documents: VendorDocumentDto[];
  createdAt: Date;
  updatedAt: Date;
}

export interface VendorListResponseDto {
  items: VendorSummaryDto[];
  meta: PaginationMeta;
}
