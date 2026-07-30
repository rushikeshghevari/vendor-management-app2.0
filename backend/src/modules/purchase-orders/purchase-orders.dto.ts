import type { PaginationMeta } from '@shared/helpers';
import type { PurchaseOrderSendChannel, PurchaseOrderStatus } from './purchase-orders.model';

/**
 * Purchase Orders module — Data Transfer Objects.
 */

export interface PurchaseOrderItemDto {
  id: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
  gstAmount: number;
  totalPrice: number;
}

export interface PurchaseOrderVendorSnapshotDto {
  companyName: string;
  address: string;
  gstin: string | null;
  contactPerson: string;
  phone: string;
  email: string;
}

export interface PurchaseOrderSummaryDto {
  id: string;
  poNumber: string;
  financialYear: string;
  poDate: Date;
  requirement: { id: string; requirementNumber: string; title: string };
  quotation: { id: string; quotationReferenceNumber: string | null };
  vendor: { id: string; companyName: string };
  department: { id: string; name: string };
  totalAmount: number;
  currency: string;
  status: PurchaseOrderStatus;
  createdBy: { id: string; firstName: string; lastName: string } | null;
  createdAt: Date;
}

export interface PurchaseOrderDetailDto extends PurchaseOrderSummaryDto {
  vendorSnapshot: PurchaseOrderVendorSnapshotDto;
  items: PurchaseOrderItemDto[];
  deliveryAddress: string | null;
  expectedDeliveryDate: Date | null;
  deliveryTerms: string | null;
  paymentTerms: string | null;
  termsAndConditions: string | null;
  poRemarks: string | null;
  submittedAt: Date | null;
  sentAt: Date | null;
  sentVia: PurchaseOrderSendChannel[];
  pdfUrl: string | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  updatedAt: Date;
}

export interface PurchaseOrderStatusCountsDto {
  total: number;
  draft: number;
  submitted: number;
  sentToVendor: number;
  vendorAccepted: number;
  vendorRejected: number;
  cancelled: number;
}

export interface PurchaseOrderListResponseDto {
  items: PurchaseOrderSummaryDto[];
  meta: PaginationMeta;
  counts: PurchaseOrderStatusCountsDto;
}

export interface SendPurchaseOrderResultDto {
  status: PurchaseOrderStatus;
  sentVia: PurchaseOrderSendChannel[];
  sentAt: Date;
  /** `wa.me` deep link with the vendor message pre-filled — present only when `WHATSAPP` was one of the requested channels; the Department User's own device sends it, there is no server-side WhatsApp API integration (see PROJECT notes). */
  whatsappShareLink: string | null;
}

export interface PurchaseOrderActivityEntryDto {
  id: string;
  description: string;
  createdAt: Date;
}

export interface PurchaseOrderEligibilityDto {
  eligible: boolean;
  reason: string | null;
  existingPurchaseOrderId: string | null;
}
