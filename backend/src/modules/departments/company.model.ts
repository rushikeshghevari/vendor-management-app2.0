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

export interface ICompany extends Document, IBaseDocument {
  name: string;
  legalName: string;
  registrationNumber: string | null;
  gstin: string | null;
  pan: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: IAddress | null;
  logo: Types.ObjectId | null;
  currency: string;
  /** 1–12; defaults to April (common Indian financial-year start) — purely a default, not locked to any locale. */
  financialYearStartMonth: number;
  timezone: string;
  status: RecordStatus;
}

const companySchema = new Schema<ICompany>({
  ...baseSchemaFields,
  name: { type: String, required: true, trim: true, unique: true, maxlength: 200 },
  legalName: { type: String, required: true, trim: true, maxlength: 200 },
  registrationNumber: { type: String, trim: true, uppercase: true, default: null },
  gstin: {
    type: String,
    trim: true,
    uppercase: true,
    default: null,
    match: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  },
  pan: {
    type: String,
    trim: true,
    uppercase: true,
    default: null,
    match: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
  },
  email: { type: String, trim: true, lowercase: true, default: null },
  phone: { type: String, trim: true, default: null },
  website: { type: String, trim: true, default: null },
  address: { type: addressSchema, default: null },
  logo: { type: Schema.Types.ObjectId, ref: 'File', default: null },
  currency: { type: String, required: true, default: 'INR' },
  financialYearStartMonth: { type: Number, required: true, default: 4, min: 1, max: 12 },
  timezone: { type: String, required: true, default: 'Asia/Kolkata' },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(companySchema);

companySchema.index({ gstin: 1 }, { unique: true, sparse: true });
companySchema.index({ status: 1, isDeleted: 1 });

export const Company = getModel<ICompany>('Company', companySchema);
