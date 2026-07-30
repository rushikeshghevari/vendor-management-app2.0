import type { PaginationMeta } from '@shared/helpers';
import type { InvoiceStatus } from './invoices.model';

/**
 * Invoices module — Data Transfer Objects.
 */

export interface InvoiceItemDto {
  purchaseOrderItem: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  taxAmount: number;
  totalPrice: number;
}

export interface InvoiceSummaryDto {
  id: string;
  invoiceNumber: string;
  vendorInvoiceNumber: string;
  purchaseOrder: { id: string; poNumber: string };
  grn: { id: string; grnNumber: string } | null;
  vendor: { id: string; companyName: string };
  department: { id: string; name: string };
  invoiceDate: Date;
  dueDate: Date;
  totalAmount: number;
  currency: string;
  status: InvoiceStatus;
  createdBy: { id: string; firstName: string; lastName: string } | null;
  createdAt: Date;
}

export interface InvoiceDetailDto extends InvoiceSummaryDto {
  items: InvoiceItemDto[];
  subtotal: number;
  totalTax: number;
  submittedAt: Date | null;
  verifiedBy: { id: string; firstName: string; lastName: string } | null;
  verifiedAt: Date | null;
  verificationRemarks: string | null;
  rejectionReason: string | null;
  paidAt: Date | null;
  remarks: string | null;
  updatedAt: Date;
}

export interface InvoiceStatusCountsDto {
  total: number;
  draft: number;
  submitted: number;
  verified: number;
  rejected: number;
  paid: number;
}

export interface InvoiceListResponseDto {
  items: InvoiceSummaryDto[];
  meta: PaginationMeta;
  counts: InvoiceStatusCountsDto;
}

export interface InvoiceActivityEntryDto {
  id: string;
  description: string;
  createdAt: Date;
}

export interface InvoiceEligibilityItemDto {
  purchaseOrderItemId: string;
  itemName: string;
  unit: string;
  acceptedQuantity: number;
  invoiceableQuantity: number;
}

export interface InvoiceEligibilityDto {
  eligible: boolean;
  reason: string | null;
  items: InvoiceEligibilityItemDto[];
}
