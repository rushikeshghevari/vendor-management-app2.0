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
 * Organizational unit. Deliberately holds no approval limits or director
 * assignments — that configurable, business-rule-heavy data lives in
 * `ApprovalMatrix` so it can be versioned/edited independently of a
 * department's identity (see DATABASE_ARCHITECTURE.md §5.5).
 */
export interface IDepartment extends Document, IBaseDocument {
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  name: string;
  code: string;
  hod: Types.ObjectId | null;
  description: string | null;
  status: RecordStatus;
}

const departmentSchema = new Schema<IDepartment>({
  ...baseSchemaFields,
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
  hod: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  description: { type: String, trim: true, maxlength: 500, default: null },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(departmentSchema);

departmentSchema.index({ company: 1, code: 1 }, { unique: true });
departmentSchema.index({ company: 1, name: 1 }, { unique: true });
departmentSchema.index({ hod: 1 });
departmentSchema.index({ status: 1, isDeleted: 1 });

export const Department = getModel<IDepartment>('Department', departmentSchema);
