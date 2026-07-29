import { Schema, type Document, type Model } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from './base.schema';

/** The independent sequences this system numbers — one Counter document per key. */
export enum CounterKey {
  Requirement = 'REQ',
  Quotation = 'QTN',
  PurchaseOrder = 'PO',
  Invoice = 'INV',
  Payment = 'PAY',
  Vendor = 'VEN',
  Grn = 'GRN',
  Company = 'CMP',
  User = 'USR',
  /** Fallback sequence for department codes when a name yields no usable abbreviation — see `departments.service.ts`'s `generateDepartmentCode`. */
  Department = 'DEPT',
}

export interface ICounter extends Document<string>, IBaseDocument {
  prefix: string;
  seq: number;
  yearWise: boolean;
  currentYear: number | null;
  lastGeneratedNumber: string | null;
  status: RecordStatus;
}

export interface ICounterModel extends Model<ICounter> {
  /**
   * Atomically increments and returns the next sequence number for `key`,
   * scoped to `year` when the counter is year-wise (creating the counter
   * document on first use). Pure data-layer primitive — formatting the
   * final human-readable number (e.g. `REQ-2026-000123`) is a service-layer
   * concern, not implemented here.
   */
  getNextSequence(key: CounterKey, year?: number): Promise<number>;
}

const counterSchema = new Schema<ICounter, ICounterModel>({
  ...baseSchemaFields,
  _id: { type: String, required: true },
  prefix: { type: String, required: true, trim: true, uppercase: true },
  seq: { type: Number, required: true, default: 0, min: 0 },
  yearWise: { type: Boolean, required: true, default: true },
  currentYear: { type: Number, default: null },
  lastGeneratedNumber: { type: String, default: null },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(counterSchema);

counterSchema.static(
  'getNextSequence',
  async function getNextSequence(
    this: ICounterModel,
    key: CounterKey,
    year?: number,
  ): Promise<number> {
    const docId = year ? `${key}_${year}` : key;

    const updated = await this.findOneAndUpdate(
      { _id: docId },
      {
        $inc: { seq: 1 },
        $setOnInsert: { prefix: key, yearWise: Boolean(year), currentYear: year ?? null },
      },
      { new: true, upsert: true },
    ).exec();

    return updated.seq;
  },
);

counterSchema.index({ status: 1 });

export const Counter = getModel<ICounter, ICounterModel>('Counter', counterSchema);
