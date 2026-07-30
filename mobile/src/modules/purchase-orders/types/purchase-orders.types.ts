/**
 * Purchase Orders module — domain types. Mirrors
 * `backend/src/modules/purchase-orders/purchase-orders.dto.ts` exactly.
 */

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'SENT_TO_VENDOR'
  | 'VENDOR_ACCEPTED'
  | 'VENDOR_REJECTED'
  | 'CANCELLED';

export type PurchaseOrderSendChannel = 'EMAIL' | 'WHATSAPP';

export interface PurchaseOrderItem {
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

export interface PurchaseOrderVendorSnapshot {
  companyName: string;
  address: string;
  gstin: string | null;
  contactPerson: string;
  phone: string;
  email: string;
}

export interface PurchaseOrderSummary {
  id: string;
  poNumber: string;
  financialYear: string;
  poDate: string;
  requirement: { id: string; requirementNumber: string; title: string };
  quotation: { id: string; quotationReferenceNumber: string | null };
  vendor: { id: string; companyName: string };
  department: { id: string; name: string };
  totalAmount: number;
  currency: string;
  status: PurchaseOrderStatus;
  createdBy: { id: string; firstName: string; lastName: string } | null;
  createdAt: string;
}

export interface PurchaseOrderDetail extends PurchaseOrderSummary {
  vendorSnapshot: PurchaseOrderVendorSnapshot;
  items: PurchaseOrderItem[];
  deliveryAddress: string | null;
  expectedDeliveryDate: string | null;
  deliveryTerms: string | null;
  paymentTerms: string | null;
  termsAndConditions: string | null;
  poRemarks: string | null;
  submittedAt: string | null;
  sentAt: string | null;
  sentVia: PurchaseOrderSendChannel[];
  pdfUrl: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  updatedAt: string;
}

export interface PurchaseOrderStatusCounts {
  total: number;
  draft: number;
  submitted: number;
  sentToVendor: number;
  vendorAccepted: number;
  vendorRejected: number;
  cancelled: number;
}

export interface PurchaseOrderListResult {
  items: PurchaseOrderSummary[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  counts: PurchaseOrderStatusCounts;
}

export interface PurchaseOrderListParams {
  page?: number;
  limit?: number;
  status?: PurchaseOrderStatus;
}

export interface PurchaseOrderEligibility {
  eligible: boolean;
  reason: string | null;
  existingPurchaseOrderId: string | null;
}

export interface SendPurchaseOrderRequest {
  channels: PurchaseOrderSendChannel[];
}

export interface SendPurchaseOrderResult {
  status: PurchaseOrderStatus;
  sentVia: PurchaseOrderSendChannel[];
  sentAt: string;
  whatsappShareLink: string | null;
}
