import { Schema, type Document, type Types } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';

export enum OnboardingTokenType {
  Onboarding = 'ONBOARDING',
  Update = 'UPDATE',
}

export enum OnboardingTokenStatus {
  Active = 'ACTIVE',
  Used = 'USED',
  Expired = 'EXPIRED',
  Revoked = 'REVOKED',
}

export interface IVendorOnboardingToken extends Document, IBaseDocument {
  tokenHash: string;
  vendor: Types.ObjectId | null;
  requirement: Types.ObjectId | null;
  quotation: Types.ObjectId | null;
  expiresAt: Date;
  isUsed: boolean;
  status: OnboardingTokenStatus;
  type: OnboardingTokenType;
  issuedBy: Types.ObjectId;
  revokedAt?: Date | null;
  revokedBy?: Types.ObjectId | null;
}

const vendorOnboardingTokenSchema = new Schema<IVendorOnboardingToken>({
  ...baseSchemaFields,
  tokenHash: { type: String, required: true, unique: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', default: null },
  requirement: { type: Schema.Types.ObjectId, ref: 'Requirement', default: null },
  quotation: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
  expiresAt: { type: Date, required: true },
  isUsed: { type: Boolean, default: false },
  status: {
    type: String,
    enum: Object.values(OnboardingTokenStatus),
    default: OnboardingTokenStatus.Active,
    required: true,
  },
  type: {
    type: String,
    enum: Object.values(OnboardingTokenType),
    default: OnboardingTokenType.Onboarding,
    required: true,
  },
  issuedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  revokedAt: { type: Date, default: null },
  revokedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
});

applyBaseSchema(vendorOnboardingTokenSchema);

vendorOnboardingTokenSchema.index({ vendor: 1, status: 1 });

export const VendorOnboardingToken = getModel<IVendorOnboardingToken>('VendorOnboardingToken', vendorOnboardingTokenSchema);
