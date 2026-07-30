/**
 * Grn module — domain types. Mirrors
 * `backend/src/modules/grn/grn.dto.ts` exactly.
 */

export type GrnStatus = 'DRAFT' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'CLOSED';

export type ItemCondition = 'GOOD' | 'DAMAGED' | 'PARTIAL_DAMAGE';

export interface GrnItem {
  purchaseOrderItem: string;
  itemName: string;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  rejectionReason: string | null;
  unit: string;
  condition: ItemCondition;
  remarks: string | null;
}

export interface GrnSummary {
  id: string;
  grnNumber: string;
  purchaseOrder: { id: string; poNumber: string };
  vendor: { id: string; companyName: string };
  department: { id: string; name: string };
  receivedBy: { id: string; firstName: string; lastName: string } | null;
  receivedDate: string;
  status: GrnStatus;
  isFullyReceived: boolean;
  createdAt: string;
}

export interface GrnDetail extends GrnSummary {
  items: GrnItem[];
  verifiedBy: { id: string; firstName: string; lastName: string } | null;
  verifiedAt: string | null;
  verificationRemarks: string | null;
  remarks: string | null;
  updatedAt: string;
}

export interface GrnStatusCounts {
  total: number;
  draft: number;
  pendingVerification: number;
  verified: number;
  rejected: number;
  closed: number;
}

export interface GrnListResult {
  items: GrnSummary[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  counts: GrnStatusCounts;
}

export interface GrnListParams {
  page?: number;
  limit?: number;
  status?: GrnStatus;
  purchaseOrder?: string;
  vendor?: string;
  department?: string;
}

export interface GrnEligibilityItem {
  purchaseOrderItemId: string;
  itemName: string;
  unit: string;
  orderedQuantity: number;
  pendingQuantity: number;
}

export interface GrnEligibility {
  eligible: boolean;
  reason: string | null;
  pendingItems: GrnEligibilityItem[];
}

export interface CreateGrnItemInput {
  purchaseOrderItem: string;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  rejectionReason?: string | null;
  condition: ItemCondition;
  remarks?: string | null;
}

export interface CreateGrnRequest {
  receivedDate: string;
  remarks?: string | null;
  items: CreateGrnItemInput[];
}

export interface VerifyGrnRequest {
  remarks?: string | null;
}

export interface RejectGrnRequest {
  reason: string;
}

export interface GrnActivityEntry {
  id: string;
  description: string;
  createdAt: string;
}
