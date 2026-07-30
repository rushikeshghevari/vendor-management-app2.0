import type { PaginationMeta } from '@shared/helpers';
import type { PaymentMethod, PaymentStatus } from './payments.model';

/**
 * Payments module — Data Transfer Objects.
 */

export interface PaymentAttachmentDto {
  id: string;
  originalName: string;
  url: string;
}

export interface PaymentSummaryDto {
  id: string;
  paymentNumber: string;
  invoice: { id: string; invoiceNumber: string };
  purchaseOrder: { id: string; poNumber: string } | null;
  vendor: { id: string; companyName: string };
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  transactionReference: string;
  paymentDate: Date;
  status: PaymentStatus;
  processedBy: { id: string; firstName: string; lastName: string } | null;
  createdAt: Date;
}

export interface PaymentDetailDto extends PaymentSummaryDto {
  releasedBy: { id: string; firstName: string; lastName: string } | null;
  releasedAt: Date | null;
  attachments: PaymentAttachmentDto[];
  remarks: string | null;
  updatedAt: Date;
}

export interface PaymentStatusCountsDto {
  total: number;
  pending: number;
  completed: number;
  failed: number;
  cancelled: number;
  reversed: number;
}

export interface PaymentListResponseDto {
  items: PaymentSummaryDto[];
  meta: PaginationMeta;
  counts: PaymentStatusCountsDto;
}

export interface PaymentActivityEntryDto {
  id: string;
  description: string;
  createdAt: Date;
}

export interface PaymentEligibilityDto {
  eligible: boolean;
  reason: string | null;
}
