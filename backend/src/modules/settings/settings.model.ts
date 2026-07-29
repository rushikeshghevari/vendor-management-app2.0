import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  getModel,
  RecordStatus,
  type IBaseDocument,
} from '@shared/database';

export enum SettingDataType {
  String = 'STRING',
  Number = 'NUMBER',
  Boolean = 'BOOLEAN',
  Object = 'OBJECT',
  Array = 'ARRAY',
}

/**
 * System-wide configuration as key/value pairs — deliberately not a
 * single monolithic document, so individual settings can be added,
 * audited (`updatedBy`), and permission-gated independently.
 */
export interface ISetting extends Document, IBaseDocument {
  /** Unique, dot-namespaced, e.g. `numbering.requirement.prefix`, `notifications.email.enabled`. */
  key: string;
  value: unknown;
  dataType: SettingDataType;
  category: string | null;
  description: string | null;
  isEditable: boolean;
  status: RecordStatus;
}

const settingSchema = new Schema<ISetting>({
  ...baseSchemaFields,
  key: { type: String, required: true, trim: true, unique: true },
  value: { type: Schema.Types.Mixed, required: true },
  dataType: { type: String, enum: Object.values(SettingDataType), required: true },
  category: { type: String, trim: true, default: null },
  description: { type: String, trim: true, default: null },
  isEditable: { type: Boolean, default: true },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(settingSchema);

settingSchema.index({ category: 1 });

export const Setting = getModel<ISetting>('Setting', settingSchema);
