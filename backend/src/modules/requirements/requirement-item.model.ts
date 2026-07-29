import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

/**
 * Line item of a `Requirement`. A separate collection (not embedded) so
 * `QuotationItem`/`PurchaseOrderItem` can reference a specific line
 * precisely, and item-level spend can be reported on independently of
 * its parent requirement — see DATABASE_ARCHITECTURE.md §1.
 *
 * Freely editable/hard-deletable while the parent `Requirement.status`
 * is `DRAFT`; append-only thereafter (enforced at the service layer).
 */
export interface IRequirementItem extends Document, IBaseDocument {
  requirement: Types.ObjectId;
  itemName: string;
  description: string | null;
  category: string | null;
  quantity: number;
  unit: string;
  estimatedUnitPrice: Types.Decimal128 | null;
  specifications: Map<string, string>;
  status: RecordStatus;
}

const requirementItemSchema = new Schema<IRequirementItem>({
  ...baseSchemaFields,
  requirement: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true },
  itemName: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, default: null },
  category: { type: String, trim: true, default: null },
  quantity: { type: Number, required: true, min: 1 },
  unit: { type: String, required: true, trim: true },
  estimatedUnitPrice: { type: Schema.Types.Decimal128, default: null },
  specifications: { type: Map, of: String, default: {} },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(requirementItemSchema);

requirementItemSchema.index({ requirement: 1 });
requirementItemSchema.index({ requirement: 1, category: 1 });

export const RequirementItem = getModel<IRequirementItem>('RequirementItem', requirementItemSchema);
