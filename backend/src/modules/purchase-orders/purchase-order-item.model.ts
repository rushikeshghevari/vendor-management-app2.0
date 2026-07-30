import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

/** Line items of a `PurchaseOrder` — auto-copied verbatim from the finalized `QuotationItem` at creation time — and the record against which receipt (`Grn`) is tracked quantity-by-quantity. */
export interface IPurchaseOrderItem extends Document, IBaseDocument {
  purchaseOrder: Types.ObjectId;
  quotationItem: Types.ObjectId;
  requirementItem: Types.ObjectId;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: Types.Decimal128;
  discountPercent: number;
  gstRate: number;
  gstAmount: Types.Decimal128;
  totalPrice: Types.Decimal128;
  /** Running total, incremented as `Grn`s are recorded against this item. */
  receivedQuantity: number;
  /** `= quantity − receivedQuantity`, kept in sync on every `Grn`. */
  pendingQuantity: number;
  status: RecordStatus;
}

const purchaseOrderItemSchema = new Schema<IPurchaseOrderItem>({
  ...baseSchemaFields,
  purchaseOrder: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true },
  quotationItem: { type: Schema.Types.ObjectId, ref: 'QuotationItem', required: true },
  requirementItem: { type: Schema.Types.ObjectId, ref: 'RequirementItem', required: true },
  itemName: { type: String, required: true, trim: true, maxlength: 200 },
  quantity: { type: Number, required: true, min: 1 },
  unit: { type: String, required: true, trim: true },
  unitPrice: { type: Schema.Types.Decimal128, required: true },
  discountPercent: { type: Number, default: 0, min: 0, max: 100 },
  gstRate: { type: Number, default: 0, min: 0, max: 100 },
  gstAmount: { type: Schema.Types.Decimal128, required: true },
  totalPrice: { type: Schema.Types.Decimal128, required: true },
  receivedQuantity: { type: Number, default: 0, min: 0 },
  pendingQuantity: { type: Number, default: 0, min: 0 },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(purchaseOrderItemSchema);

purchaseOrderItemSchema.pre('validate', function initPendingQuantity() {
  if (this.isNew && this.pendingQuantity === 0 && this.receivedQuantity === 0) {
    this.pendingQuantity = this.quantity;
  }
});

purchaseOrderItemSchema.index({ purchaseOrder: 1 });
purchaseOrderItemSchema.index({ quotationItem: 1 });

export const PurchaseOrderItem = getModel<IPurchaseOrderItem>(
  'PurchaseOrderItem',
  purchaseOrderItemSchema,
);
