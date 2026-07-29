import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

export interface IPermission extends Document, IBaseDocument {
  /** Matches a backend module name, e.g. `requirements`, `purchase-orders`. */
  module: string;
  action: string;
  /** `` `${module}:${action}` ``, e.g. `quotations:approve`. */
  code: string;
  description: string | null;
  status: RecordStatus;
}

const permissionSchema = new Schema<IPermission>({
  ...baseSchemaFields,
  module: { type: String, required: true, trim: true, lowercase: true },
  action: { type: String, required: true, trim: true, lowercase: true },
  code: { type: String, required: true, trim: true, lowercase: true, unique: true },
  description: { type: String, trim: true, maxlength: 300, default: null },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(permissionSchema);

permissionSchema.pre('validate', function setCode() {
  if (this.module && this.action) {
    this.code = `${this.module}:${this.action}`;
  }
});

permissionSchema.index({ module: 1, action: 1 }, { unique: true });

export const Permission = getModel<IPermission>('Permission', permissionSchema);
