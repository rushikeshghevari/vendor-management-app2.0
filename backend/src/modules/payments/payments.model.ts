import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';

/**
 * PENDING -> COMPLETED (via `release()`, which also calls
 * `InvoicesService.markPaid()`) — no gateway integration exists in this
 * system, so PROCESSING/FAILED/REVERSED stay defined for a future
 * gateway-backed flow but are never set by anything today, the same
 * "defined but not yet reachable" treatment `InvoiceStatus.Paid` got
 * before this module existed.
 */
export enum PaymentStatus {
  Pending = 'PENDING',
  Processing = 'PROCESSING',
  Completed = 'COMPLETED',
  Failed = 'FAILED',
  Cancelled = 'CANCELLED',
  Reversed = 'REVERSED',
}

export enum PaymentMethod {
  BankTransfer = 'BANK_TRANSFER',
  Cheque = 'CHEQUE',
  Upi = 'UPI',
  Neft = 'NEFT',
  Rtgs = 'RTGS',
  DemandDraft = 'DEMAND_DRAFT',
  Cash = 'CASH',
  Other = 'OTHER',
}

/** Payment Department's record of money sent against a single VERIFIED `Invoice` — see `PaymentsService`'s own class doc comment for the full lifecycle. No partial payments: one `Invoice` has at most one `Payment`, enforced by the unique index on `invoice` below. */
export interface IPayment extends Document, IBaseDocument {
  paymentNumber: string;
  invoice: Types.ObjectId;
  vendor: Types.ObjectId;
  purchaseOrder: Types.ObjectId | null;
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  /** Always exactly `Invoice.totalAmount`/`Invoice.currency` at the moment this payment was recorded — never client-supplied, since no partial payments are supported. */
  amount: Types.Decimal128;
  currency: string;
  paymentMethod: PaymentMethod;
  /** UTR / bank reference / transaction number. */
  transactionReference: string;
  paymentDate: Date;
  status: PaymentStatus;
  /** Who recorded this payment (Payment Department). */
  processedBy: Types.ObjectId;
  releasedBy: Types.ObjectId | null;
  releasedAt: Date | null;
  /** Payment proof (screenshots/receipts) — `File` documents, never duplicated file metadata. */
  attachments: Types.ObjectId[];
}

const paymentSchema = new Schema<IPayment>({
  ...baseSchemaFields,
  paymentNumber: { type: String, required: true, trim: true, unique: true, immutable: true },
  invoice: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true, immutable: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, immutable: true },
  purchaseOrder: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null, immutable: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true, immutable: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  amount: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, default: 'INR' },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  transactionReference: { type: String, required: true, trim: true },
  paymentDate: { type: Date, required: true },
  status: {
    type: String,
    enum: Object.values(PaymentStatus),
    default: PaymentStatus.Pending,
    required: true,
  },
  processedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  releasedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  releasedAt: { type: Date, default: null },
  attachments: [{ type: Schema.Types.ObjectId, ref: 'File' }],
});

applyBaseSchema(paymentSchema);

// "One Invoice = One Payment" — structural, not just a runtime check.
paymentSchema.index({ invoice: 1 }, { unique: true });
paymentSchema.index({ vendor: 1, paymentDate: -1 });
paymentSchema.index({ status: 1 });

export const Payment = getModel<IPayment>('Payment', paymentSchema);
