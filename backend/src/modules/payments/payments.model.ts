import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';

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

/** Payment Department's record of money actually sent against an `Invoice`. Supports partial payments — multiple `Payment` documents per `Invoice`. */
export interface IPayment extends Document, IBaseDocument {
  paymentNumber: string;
  invoice: Types.ObjectId;
  vendor: Types.ObjectId;
  purchaseOrder: Types.ObjectId | null;
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  amount: Types.Decimal128;
  currency: string;
  paymentMethod: PaymentMethod;
  transactionReference: string | null;
  paymentDate: Date;
  status: PaymentStatus;
  processedBy: Types.ObjectId;
  attachments: Types.ObjectId[];
}

const paymentSchema = new Schema<IPayment>({
  ...baseSchemaFields,
  paymentNumber: { type: String, required: true, trim: true, unique: true },
  invoice: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
  purchaseOrder: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  amount: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, default: 'INR' },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  transactionReference: { type: String, trim: true, default: null },
  paymentDate: { type: Date, required: true },
  status: {
    type: String,
    enum: Object.values(PaymentStatus),
    default: PaymentStatus.Pending,
    required: true,
  },
  processedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  attachments: [{ type: Schema.Types.ObjectId, ref: 'File' }],
});

applyBaseSchema(paymentSchema);

paymentSchema.index({ invoice: 1 });
paymentSchema.index({ vendor: 1, paymentDate: -1 });
paymentSchema.index({ status: 1 });

export const Payment = getModel<IPayment>('Payment', paymentSchema);
