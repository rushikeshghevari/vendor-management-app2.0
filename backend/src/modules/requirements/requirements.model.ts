import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import {
  applyBaseSchema,
  baseSchemaFields,
  approvalActionSchema,
  getModel,
  type IApprovalAction,
  type IBaseDocument,
} from '@shared/database';

/** See DATABASE_ARCHITECTURE.md §8.1 for the full lifecycle diagram. */
export enum RequirementStatus {
  Draft = 'DRAFT',
  PendingHodApproval = 'PENDING_HOD_APPROVAL',
  HodRejected = 'HOD_REJECTED',
  Approved = 'APPROVED',
  QuotationCollection = 'QUOTATION_COLLECTION',
  QuotationComparison = 'QUOTATION_COMPARISON',
  QuotationSelected = 'QUOTATION_SELECTED',
  PoIssued = 'PO_ISSUED',
  Completed = 'COMPLETED',
  Cancelled = 'CANCELLED',
  Closed = 'CLOSED',
}

export enum RequirementPriority {
  Low = 'LOW',
  Normal = 'NORMAL',
  High = 'HIGH',
  Urgent = 'URGENT',
}

export interface IRequirement extends Document, IBaseDocument {
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  requirementNumber: string;
  title: string;
  description: string | null;
  department: Types.ObjectId;
  requestedBy: Types.ObjectId;
  status: RequirementStatus;
  priority: RequirementPriority;
  requiredByDate: Date | null;
  estimatedBudget: Types.Decimal128 | null;
  hodApproval: IApprovalAction;
  submittedAt: Date | null;
  /** How long an invited vendor has to respond — copied onto each `VendorSubmission.tokenExpiresAt`. */
  quotationValidityDays: number;
  selectedQuotation: Types.ObjectId | null;
}

const requirementSchema = new Schema<IRequirement>({
  ...baseSchemaFields,
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  requirementNumber: { type: String, required: true, trim: true, unique: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, default: null },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: {
    type: String,
    enum: Object.values(RequirementStatus),
    default: RequirementStatus.Draft,
    required: true,
  },
  priority: {
    type: String,
    enum: Object.values(RequirementPriority),
    default: RequirementPriority.Normal,
  },
  requiredByDate: { type: Date, default: null },
  estimatedBudget: { type: Schema.Types.Decimal128, default: null },
  hodApproval: { type: approvalActionSchema, default: () => ({}) },
  submittedAt: { type: Date, default: null },
  quotationValidityDays: { type: Number, required: true, default: 15, min: 1 },
  selectedQuotation: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null },
});

applyBaseSchema(requirementSchema);

requirementSchema.index({ department: 1, status: 1, createdAt: -1 });
requirementSchema.index({ requestedBy: 1, createdAt: -1 });
requirementSchema.index({ status: 1, 'hodApproval.user': 1 });
requirementSchema.index({ company: 1, branch: 1, status: 1 });

export const Requirement = getModel<IRequirement>('Requirement', requirementSchema);
