import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';

export enum PurchaseOrderStatus {
  Draft = 'DRAFT',
  Issued = 'ISSUED',
  Acknowledged = 'ACKNOWLEDGED',
  PartiallyReceived = 'PARTIALLY_RECEIVED',
  FullyReceived = 'FULLY_RECEIVED',
  Closed = 'CLOSED',
  Cancelled = 'CANCELLED',
}

/** The formal order sent to the winning vendor once their `Quotation` is approved. */
export interface IPurchaseOrder extends Document, IBaseDocument {
  poNumber: string;
  quotation: Types.ObjectId;
  requirement: Types.ObjectId;
  vendor: Types.ObjectId;
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  department: Types.ObjectId;
  totalAmount: Types.Decimal128;
  currency: string;
  status: PurchaseOrderStatus;
  deliveryAddress: string | null;
  expectedDeliveryDate: Date | null;
  termsAndConditions: string | null;
  issuedAt: Date | null;
  acknowledgedAt: Date | null;
  attachments: Types.ObjectId[];
}

const purchaseOrderSchema = new Schema<IPurchaseOrder>({
  ...baseSchemaFields,
  poNumber: { type: String, required: true, trim: true, unique: true },
  quotation: { type: Schema.Types.ObjectId, ref: 'Quotation', required: true, unique: true },
  requirement: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  totalAmount: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, default: 'INR' },
  status: {
    type: String,
    enum: Object.values(PurchaseOrderStatus),
    default: PurchaseOrderStatus.Draft,
    required: true,
  },
  deliveryAddress: { type: String, trim: true, default: null },
  expectedDeliveryDate: { type: Date, default: null },
  termsAndConditions: { type: String, default: null },
  issuedAt: { type: Date, default: null },
  acknowledgedAt: { type: Date, default: null },
  attachments: [{ type: Schema.Types.ObjectId, ref: 'File' }],
});

applyBaseSchema(purchaseOrderSchema);

purchaseOrderSchema.index({ vendor: 1, status: 1 });
purchaseOrderSchema.index({ department: 1, status: 1, createdAt: -1 });

export const PurchaseOrder = getModel<IPurchaseOrder>('PurchaseOrder', purchaseOrderSchema);
