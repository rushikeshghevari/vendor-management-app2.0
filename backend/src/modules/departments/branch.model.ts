import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  addressSchema,
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IAddress,
  type IBaseDocument,
} from '@shared/database';

export interface IBranch extends Document, IBaseDocument {
  company: Types.ObjectId;
  name: string;
  code: string;
  address: IAddress | null;
  contactPerson: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  isHeadOffice: boolean;
  status: RecordStatus;
}

const branchSchema = new Schema<IBranch>({
  ...baseSchemaFields,
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
  address: { type: addressSchema, default: null },
  contactPerson: { type: String, trim: true, default: null },
  contactPhone: { type: String, trim: true, default: null },
  contactEmail: { type: String, trim: true, lowercase: true, default: null },
  isHeadOffice: { type: Boolean, default: false },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(branchSchema);

branchSchema.index({ company: 1, code: 1 }, { unique: true });
branchSchema.index({ company: 1, status: 1 });

export const Branch = getModel<IBranch>('Branch', branchSchema);
