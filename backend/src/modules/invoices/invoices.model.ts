import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';
import { ZERO_DECIMAL128 } from '@shared/helpers';

/**
 * DRAFT -> SUBMITTED -> VERIFIED/REJECTED, or VERIFIED -> PAID once the
 * (not-yet-built) Payment module settles it. No PENDING_VERIFICATION/
 * DISPUTED/APPROVED_FOR_PAYMENT/PARTIALLY_PAID/CANCELLED — this system's
 * Invoice status represents only the invoice's own workflow, the same
 * "no fulfillmentStatus on PurchaseOrder" philosophy applied here too.
 */
export enum InvoiceStatus {
  Draft = 'DRAFT',
  Submitted = 'SUBMITTED',
  Verified = 'VERIFIED',
  Rejected = 'REJECTED',
  Paid = 'PAID',
}

/** Auto-populated from the corresponding `PurchaseOrderItem` at creation time — `quantity` is the only field the Department User actually chooses (partial invoicing). */
export interface IInvoiceItem {
  purchaseOrderItem: Types.ObjectId;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: Types.Decimal128;
  discountPercent: number;
  taxRate: number;
  taxAmount: Types.Decimal128;
  totalPrice: Types.Decimal128;
}

const invoiceItemSchema = new Schema<IInvoiceItem>(
  {
    purchaseOrderItem: { type: Schema.Types.ObjectId, ref: 'PurchaseOrderItem', required: true },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true, trim: true },
    unitPrice: { type: Schema.Types.Decimal128, required: true },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    taxRate: { type: Number, default: 0, min: 0, max: 100 },
    taxAmount: { type: Schema.Types.Decimal128, default: ZERO_DECIMAL128 },
    totalPrice: { type: Schema.Types.Decimal128, required: true },
  },
  { _id: false },
);

/**
 * Vendor's bill against a single VERIFIED `Grn` — see `InvoicesService`'s
 * own class doc comment for the full lifecycle and the 3-way match (PO ↔
 * GRN ↔ Invoice) it enforces before this can ever be created.
 */
export interface IInvoice extends Document, IBaseDocument {
  invoiceNumber: string;
  /** The vendor's own invoice number/reference, as printed on their bill — distinct from `invoiceNumber`, this system's own generated identifier. */
  vendorInvoiceNumber: string;
  purchaseOrder: Types.ObjectId;
  /** The GRN(s) this invoice was raised against — always exactly one today (`from-grn/:grnId`), kept as an array for a future multi-GRN invoice without a schema change. */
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
  currency: string;
  status: InvoiceStatus;
  submittedAt: Date | null;
  verifiedBy: Types.ObjectId | null;
  verifiedAt: Date | null;
  /** Accounts' own note on the verify decision — optional; see `rejectionReason` for the required-on-reject counterpart. */
  verificationRemarks: string | null;
  rejectionReason: string | null;
  paidAt: Date | null;
  attachments: Types.ObjectId[];
}

const invoiceSchema = new Schema<IInvoice>({
  ...baseSchemaFields,
  invoiceNumber: { type: String, required: true, trim: true, unique: true, immutable: true },
  vendorInvoiceNumber: { type: String, required: true, trim: true },
  // `immutable: true` on purchaseOrder/grns/vendor — "Invoice must
  // permanently reference: Purchase Order ID, GRN ID, Vendor ID."
  purchaseOrder: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, immutable: true },
  grns: { type: [{ type: Schema.Types.ObjectId, ref: 'Grn' }], required: true, immutable: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, immutable: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  invoiceDate: { type: Date, required: true },
  dueDate: { type: Date, required: true },
  items: {
    type: [invoiceItemSchema],
    required: true,
    validate: {
      validator: (items: IInvoiceItem[]) => items.length > 0,
      message: 'An invoice must have at least one item',
    },
  },
  subtotal: { type: Schema.Types.Decimal128, required: true },
  totalTax: { type: Schema.Types.Decimal128, default: ZERO_DECIMAL128 },
  totalAmount: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, default: 'INR' },
  status: {
    type: String,
    enum: Object.values(InvoiceStatus),
    default: InvoiceStatus.Draft,
    required: true,
  },
  submittedAt: { type: Date, default: null },
  verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  verifiedAt: { type: Date, default: null },
  verificationRemarks: { type: String, trim: true, maxlength: 1000, default: null },
  rejectionReason: { type: String, trim: true, default: null },
  paidAt: { type: Date, default: null },
  attachments: [{ type: Schema.Types.ObjectId, ref: 'File' }],
});

applyBaseSchema(invoiceSchema);

invoiceSchema.pre('validate', function checkCrossFieldRules() {
  if (this.dueDate < this.invoiceDate) {
    this.invalidate('dueDate', 'dueDate must be on or after invoiceDate');
  }
  if (this.status === InvoiceStatus.Rejected && !this.rejectionReason) {
    this.invalidate('rejectionReason', 'rejectionReason is required when status is REJECTED');
  }
});

invoiceSchema.index({ vendor: 1, vendorInvoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ purchaseOrder: 1 });
invoiceSchema.index({ grns: 1 });
invoiceSchema.index({ status: 1, dueDate: 1 });

export const Invoice = getModel<IInvoice>('Invoice', invoiceSchema);
