import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

/** A vendor's priced response to one specific `RequirementItem`. */
export interface IQuotationItem extends Document, IBaseDocument {
  quotation: Types.ObjectId;
  requirementItem: Types.ObjectId;
  itemName: string;
  specification: string | null;
  quantity: number;
  unit: string;
  unitPrice: Types.Decimal128;
  /** Percentage, applied before tax — distinct from `taxRate`, which is GST. */
  discountPercent: number;
  taxRate: number;
  taxAmount: Types.Decimal128;
  totalPrice: Types.Decimal128;
  deliveryDays: number | null;
  status: RecordStatus;
}

const quotationItemSchema = new Schema<IQuotationItem>({
  ...baseSchemaFields,
  quotation: { type: Schema.Types.ObjectId, ref: 'Quotation', required: true },
  requirementItem: { type: Schema.Types.ObjectId, ref: 'RequirementItem', required: true },
  itemName: { type: String, required: true, trim: true, maxlength: 200 },
  specification: { type: String, trim: true, default: null, maxlength: 1000 },
  quantity: { type: Number, required: true, min: 1 },
  unit: { type: String, required: true, trim: true },
  unitPrice: { type: Schema.Types.Decimal128, required: true },
  discountPercent: { type: Number, default: 0, min: 0, max: 100 },
  taxRate: { type: Number, default: 0, min: 0, max: 100 },
  taxAmount: { type: Schema.Types.Decimal128, default: null },
  totalPrice: { type: Schema.Types.Decimal128, required: true },
  deliveryDays: { type: Number, default: null, min: 0 },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(quotationItemSchema);

quotationItemSchema.index({ quotation: 1 });
quotationItemSchema.index({ requirementItem: 1 });

export const QuotationItem = getModel<IQuotationItem>('QuotationItem', quotationItemSchema);
