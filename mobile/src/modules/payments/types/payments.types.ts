/**
 * Payments module — domain types. Mirrors
 * `backend/src/modules/payments/payments.dto.ts` exactly.
 */

export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'REVERSED';

export type PaymentMethod = 'BANK_TRANSFER' | 'CHEQUE' | 'UPI' | 'NEFT' | 'RTGS' | 'DEMAND_DRAFT' | 'CASH' | 'OTHER';

export interface PaymentAttachment {
  id: string;
  originalName: string;
  url: string;
}

export interface PaymentSummary {
  id: string;
  paymentNumber: string;
  invoice: { id: string; invoiceNumber: string };
  purchaseOrder: { id: string; poNumber: string } | null;
  vendor: { id: string; companyName: string };
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  transactionReference: string;
  paymentDate: string;
  status: PaymentStatus;
  processedBy: { id: string; firstName: string; lastName: string } | null;
  createdAt: string;
}

export interface PaymentDetail extends PaymentSummary {
  releasedBy: { id: string; firstName: string; lastName: string } | null;
  releasedAt: string | null;
  attachments: PaymentAttachment[];
  remarks: string | null;
  updatedAt: string;
}

export interface PaymentStatusCounts {
  total: number;
  pending: number;
  completed: number;
  failed: number;
  cancelled: number;
  reversed: number;
}

export interface PaymentListResult {
  items: PaymentSummary[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  counts: PaymentStatusCounts;
}

export interface PaymentListParams {
  page?: number;
  limit?: number;
  status?: PaymentStatus;
  purchaseOrder?: string;
  vendor?: string;
  invoice?: string;
}

export interface PaymentEligibility {
  eligible: boolean;
  reason: string | null;
}

/** RN document-picker result — same shape `quotations.types.ts`'s own `PickedFile` uses. */
export interface PickedPaymentProof {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

export interface CreatePaymentRequest {
  paymentMethod: PaymentMethod;
  transactionReference: string;
  paymentDate: string;
  remarks?: string | null;
  files: PickedPaymentProof[];
}

export interface PaymentActivityEntry {
  id: string;
  description: string;
  createdAt: string;
}
