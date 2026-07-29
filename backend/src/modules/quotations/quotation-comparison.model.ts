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
 * An explicit, auditable record of *how* a winning quotation was chosen
 * — not derived on-the-fly, so the reasoning behind a procurement
 * decision survives even if the underlying quotations later change status.
 */
export interface ICriterion {
  name: string;
  weight: number;
}

export interface IScoreEntry {
  quotation: Types.ObjectId;
  criterion: string;
  score: number;
  remarks: string | null;
}

const criterionSchema = new Schema<ICriterion>(
  {
    name: { type: String, required: true, trim: true },
    weight: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false },
);

const scoreEntrySchema = new Schema<IScoreEntry>(
  {
    quotation: { type: Schema.Types.ObjectId, ref: 'Quotation', required: true },
    criterion: { type: String, required: true, trim: true },
    score: { type: Number, required: true, min: 0, max: 10 },
    remarks: { type: String, trim: true, default: null },
  },
  { _id: false },
);

export interface IQuotationComparison extends Document, IBaseDocument {
  requirement: Types.ObjectId;
  quotations: Types.ObjectId[];
  criteria: ICriterion[];
  scores: IScoreEntry[];
  recommendedQuotation: Types.ObjectId | null;
  finalDecision: Types.ObjectId | null;
  decisionRemarks: string | null;
  comparedBy: Types.ObjectId;
  comparedAt: Date;
  status: RecordStatus;
}

const quotationComparisonSchema = new Schema<IQuotationComparison>({
  ...baseSchemaFields,
  requirement: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true, unique: true },
  quotations: [{ type: Schema.Types.ObjectId, ref: 'Quotation', required: true }],
  criteria: { type: [criterionSchema], default: [] },
  scores: { type: [scoreEntrySchema], default: [] },
  recommendedQuotation: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
  finalDecision: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
  decisionRemarks: { type: String, trim: true, default: null },
  comparedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  comparedAt: { type: Date, required: true, default: () => new Date() },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(quotationComparisonSchema);

export const QuotationComparison = getModel<IQuotationComparison>(
  'QuotationComparison',
  quotationComparisonSchema,
);
