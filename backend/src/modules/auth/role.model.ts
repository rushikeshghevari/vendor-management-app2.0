import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';
import type { Role as RoleCode } from '@shared/constants';
import { ROLES as ROLE_CODES } from '@shared/constants';

export interface IRole extends Document, IBaseDocument {
  name: string;
  /** Must stay identical to `shared/constants/roles.constants.ts` — system logic (e.g. Approval Matrix CEO routing) checks this code, never `name`. */
  code: RoleCode;
  description: string | null;
  permissions: Types.ObjectId[];
  /** True for the 8 seeded roles — `code` is immutable for these, enforced at the service layer, not the schema. */
  isSystemRole: boolean;
  status: RecordStatus;
}

const roleSchema = new Schema<IRole>({
  ...baseSchemaFields,
  name: { type: String, required: true, trim: true, unique: true, maxlength: 100 },
  code: { type: String, required: true, enum: ROLE_CODES, unique: true },
  description: { type: String, trim: true, maxlength: 300, default: null },
  permissions: [{ type: Schema.Types.ObjectId, ref: 'Permission' }],
  isSystemRole: { type: Boolean, default: true },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(roleSchema);

export const Role = getModel<IRole>('Role', roleSchema);
