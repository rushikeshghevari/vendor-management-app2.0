import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';
import { ZERO_DECIMAL128 } from '@shared/helpers';

export enum InvoiceStatus {
  Submitted = 'SUBMITTED',
  PendingVerification = 'PENDING_VERIFICATION',
  Verified = 'VERIFIED',
  Disputed = 'DISPUTED',
  ApprovedForPayment = 'APPROVED_FOR_PAYMENT',
  PartiallyPaid = 'PARTIALLY_PAID',
  Paid = 'PAID',
  Rejected = 'REJECTED',
  Cancelled = 'CANCELLED',
}

export interface IInvoiceItem {
  purchaseOrderItem: Types.ObjectId;
  itemName: string;
  quantity: number;
  unitPrice: Types.Decimal128;
  taxRate: number;
  taxAmount: Types.Decimal128;
  totalPrice: Types.Decimal128;
}

const invoiceItemSchema = new Schema<IInvoiceItem>(
  {
    purchaseOrderItem: { type: Schema.Types.ObjectId, ref: 'PurchaseOrderItem', required: true },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 },
    unitPrice: { type: Schema.Types.Decimal128, required: true },
    taxRate: { type: Number, default: 0, min: 0, max: 100 },
    taxAmount: { type: Schema.Types.Decimal128, default: ZERO_DECIMAL128 },
    totalPrice: { type: Schema.Types.Decimal128, required: true },
  },
  { _id: false },
);

/** Vendor's bill against a `PurchaseOrder`, verified by Accounts via a 3-way match (PO ↔ GRN ↔ Invoice) before payment is authorized. */
export interface IInvoice extends Document, IBaseDocument {
  invoiceNumber: string;
  vendorInvoiceNumber: string;
  purchaseOrder: Types.ObjectId;
  grns: Types.ObjectId[];
  vendor: Types.ObjectId;
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  department: Types.ObjectId;
  invoiceDate: Date;
  dueDate: Date;
  items: IInvoiceItem[];
  subtotal: Types.Decimal128;
  totalTax: Types.Decimal128;
  totalAmount: Types.Decimal128;
  amountPaid: Types.Decimal128;
  amountDue: Types.Decimal128;
  currency: string;
  status: InvoiceStatus;
  submittedVia: Types.ObjectId | null;
  verifiedBy: Types.ObjectId | null;
  verifiedAt: Date | null;
  disputeReason: string | null;
  attachments: Types.ObjectId[];
}

const invoiceSchema = new Schema<IInvoice>({
  ...baseSchemaFields,
  invoiceNumber: { type: String, required: true, trim: true, unique: true },
  vendorInvoiceNumber: { type: String, required: true, trim: true },
  purchaseOrder: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true },
  grns: [{ type: Schema.Types.ObjectId, ref: 'Grn' }],
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  invoiceDate: { type: Date, required: true },
  dueDate: { type: Date, required: true },
  items: { type: [invoiceItemSchema], required: true },
  subtotal: { type: Schema.Types.Decimal128, required: true },
  totalTax: { type: Schema.Types.Decimal128, default: ZERO_DECIMAL128 },
  totalAmount: { type: Schema.Types.Decimal128, required: true },
  amountPaid: { type: Schema.Types.Decimal128, default: ZERO_DECIMAL128 },
  amountDue: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, default: 'INR' },
  status: {
    type: String,
    enum: Object.values(InvoiceStatus),
    default: InvoiceStatus.Submitted,
    required: true,
  },
  submittedVia: { type: Schema.Types.ObjectId, ref: 'VendorSubmission', default: null },
  verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  verifiedAt: { type: Date, default: null },
  disputeReason: { type: String, trim: true, default: null },
  attachments: [{ type: Schema.Types.ObjectId, ref: 'File' }],
});

applyBaseSchema(invoiceSchema);

invoiceSchema.pre('validate', function checkCrossFieldRules() {
  if (this.dueDate < this.invoiceDate) {
    this.invalidate('dueDate', 'dueDate must be on or after invoiceDate');
  }
  if (this.status === InvoiceStatus.Disputed && !this.disputeReason) {
    this.invalidate('disputeReason', 'disputeReason is required when status is DISPUTED');
  }
});

invoiceSchema.index({ vendor: 1, vendorInvoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ purchaseOrder: 1 });
invoiceSchema.index({ status: 1, dueDate: 1 });

export const Invoice = getModel<IInvoice>('Invoice', invoiceSchema);
