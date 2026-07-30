import type { PaginationMeta } from '@shared/helpers';
import type { GrnStatus, ItemCondition } from './grn.model';

/**
 * Grn module — Data Transfer Objects.
 */

export interface GrnItemDto {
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

export interface GrnSummaryDto {
  id: string;
  grnNumber: string;
  purchaseOrder: { id: string; poNumber: string };
  vendor: { id: string; companyName: string };
  department: { id: string; name: string };
  receivedBy: { id: string; firstName: string; lastName: string } | null;
  receivedDate: Date;
  status: GrnStatus;
  isFullyReceived: boolean;
  createdAt: Date;
}

export interface GrnDetailDto extends GrnSummaryDto {
  items: GrnItemDto[];
  verifiedBy: { id: string; firstName: string; lastName: string } | null;
  verifiedAt: Date | null;
  verificationRemarks: string | null;
  remarks: string | null;
  updatedAt: Date;
}

export interface GrnStatusCountsDto {
  total: number;
  draft: number;
  pendingVerification: number;
  verified: number;
  rejected: number;
  closed: number;
}

export interface GrnListResponseDto {
  items: GrnSummaryDto[];
  meta: PaginationMeta;
  counts: GrnStatusCountsDto;
}

export interface GrnActivityEntryDto {
  id: string;
  description: string;
  createdAt: Date;
}

export interface GrnEligibilityItemDto {
  purchaseOrderItemId: string;
  itemName: string;
  unit: string;
  orderedQuantity: number;
  pendingQuantity: number;
}

export interface GrnEligibilityDto {
  eligible: boolean;
  reason: string | null;
  pendingItems: GrnEligibilityItemDto[];
}
