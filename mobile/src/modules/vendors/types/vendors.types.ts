/**
 * Vendors module — domain types. Mirrors
 * `backend/src/modules/vendors/vendors.dto.ts` exactly.
 */

export type VendorStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'INACTIVE' | 'BLACKLISTED';

export type VendorType = 'MANUFACTURER' | 'DISTRIBUTOR' | 'SERVICE_PROVIDER' | 'CONTRACTOR' | 'RETAILER' | 'OTHER';

/** "Constitution of Business" — legal structure, distinct from `VendorType`'s supply-role classification. */
export type VendorConstitution = 'COMPANY' | 'PARTNERSHIP' | 'PROPRIETORSHIP' | 'INDIVIDUAL';

export type VendorDocumentType =
  | 'GST_CERTIFICATE'
  | 'PAN_CARD'
  | 'CANCELLED_CHEQUE'
  | 'COMPANY_REGISTRATION_CERTIFICATE'
  | 'MSME_CERTIFICATE'
  | 'ISO_CERTIFICATE'
  | 'AUTHORIZATION_LETTER'
  | 'OTHER';

export interface VendorSummary {
  id: string;
  vendorCode: string;
  companyName: string;
  email: string;
  mobileNumber: string;
  vendorType: VendorType;
  category: string[];
  status: VendorStatus;
}

export interface VendorDocument {
  id: string;
  documentType: VendorDocumentType;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  expiryDate: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface VendorDetail extends VendorSummary {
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
  approvedDate: string | null;
  totalPurchaseAmount: number;
  notes: string | null;
  documents: VendorDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface VendorListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: VendorStatus;
  vendorType?: VendorType;
  category?: string;
}

export interface VendorListResult {
  items: VendorSummary[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export interface CreateVendorRequest {
  companyName: string;
  legalName: string;
  gstin?: string | null;
  pan?: string | null;
  contactPerson: string;
  mobileNumber: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  vendorType?: VendorType;
  category?: string[];
}

export interface UpdateVendorStatusRequest {
  status: VendorStatus;
  blacklistReason?: string | null;
}

export interface InviteVendorRequest {
  requirementId: string;
  contactName?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  validityDays?: number;
}

export interface InviteVendorResponse {
  submissionId: string;
  portalUrl: string;
  tokenExpiresAt: string;
}

export interface VendorCheckParams {
  gstin?: string;
  pan?: string;
  mobileNumber?: string;
  email?: string;
}

export interface VendorCheckResult {
  exists: boolean;
  vendor: VendorDetail | null;
  isActive: boolean;
  isComplete: boolean;
  missingFields: string[];
  gstStatus: 'PRESENT' | 'MISSING';
  panStatus: 'PRESENT' | 'MISSING';
  bankStatus: 'PRESENT' | 'MISSING';
  upiStatus: 'PRESENT' | 'MISSING';
  documentsStatus: 'VERIFIED' | 'UNVERIFIED' | 'MISSING';
}
