/**
 * Invoices module — domain types. Mirrors
 * `backend/src/modules/invoices/invoices.dto.ts` exactly.
 */

export type InvoiceStatus = 'DRAFT' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'PAID';

export interface InvoiceItem {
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

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  vendorInvoiceNumber: string;
  purchaseOrder: { id: string; poNumber: string };
  grn: { id: string; grnNumber: string } | null;
  vendor: { id: string; companyName: string };
  department: { id: string; name: string };
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  currency: string;
  status: InvoiceStatus;
  createdBy: { id: string; firstName: string; lastName: string } | null;
  createdAt: string;
}

export interface InvoiceDetail extends InvoiceSummary {
  items: InvoiceItem[];
  subtotal: number;
  totalTax: number;
  submittedAt: string | null;
  verifiedBy: { id: string; firstName: string; lastName: string } | null;
  verifiedAt: string | null;
  verificationRemarks: string | null;
  rejectionReason: string | null;
  paidAt: string | null;
  remarks: string | null;
  updatedAt: string;
}

export interface InvoiceStatusCounts {
  total: number;
  draft: number;
  submitted: number;
  verified: number;
  rejected: number;
  paid: number;
}

export interface InvoiceListResult {
  items: InvoiceSummary[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  counts: InvoiceStatusCounts;
}

export interface InvoiceListParams {
  page?: number;
  limit?: number;
  status?: InvoiceStatus;
  purchaseOrder?: string;
  vendor?: string;
  department?: string;
}

export interface InvoiceEligibilityItem {
  purchaseOrderItemId: string;
  itemName: string;
  unit: string;
  acceptedQuantity: number;
  invoiceableQuantity: number;
}

export interface InvoiceEligibility {
  eligible: boolean;
  reason: string | null;
  items: InvoiceEligibilityItem[];
}

export interface CreateInvoiceItemInput {
  purchaseOrderItem: string;
  quantity: number;
}

export interface CreateInvoiceRequest {
  vendorInvoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  remarks?: string | null;
  items: CreateInvoiceItemInput[];
}

export interface VerifyInvoiceRequest {
  remarks?: string | null;
}

export interface RejectInvoiceRequest {
  reason: string;
}

export interface InvoiceActivityEntry {
  id: string;
  description: string;
  createdAt: string;
}
