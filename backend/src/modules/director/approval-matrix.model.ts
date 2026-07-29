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
 * The completely-configurable source of truth for "who approves a
 * quotation of a given amount, for a given company/branch/department."
 * Range-based (`minAmount`–`maxAmount`) and prioritized rather than a
 * single hardcoded threshold, so new approval tiers (e.g. a third tier
 * requiring director1 + director2 + CEO together) can be added later as
 * a document, without a schema or code change. See
 * DATABASE_ARCHITECTURE.md §6 for the routing logic this schema supports.
 *
 * "Active" from the field brief is expressed via the shared `status`
 * field (ACTIVE/INACTIVE/ARCHIVED) rather than a separate redundant
 * boolean.
 */
export interface IApprovalMatrix extends Document, IBaseDocument {
  company: Types.ObjectId;
  /** `null` = applies company-wide across every branch. */
  branch: Types.ObjectId | null;
  /** `null` = applies to every department under the resolved company/branch scope. */
  department: Types.ObjectId | null;
  director1: Types.ObjectId | null;
  director2: Types.ObjectId | null;
  ceo: Types.ObjectId | null;
  minAmount: Types.Decimal128;
  /** `null` = no upper bound — this tier applies to everything above `minAmount`. */
  maxAmount: Types.Decimal128 | null;
  /** Lower number = evaluated first when more than one tier's range could match. */
  priority: number;
  currency: string;
  status: RecordStatus;
}

const approvalMatrixSchema = new Schema<IApprovalMatrix>({
  ...baseSchemaFields,
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  director1: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  director2: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  ceo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  minAmount: { type: Schema.Types.Decimal128, required: true },
  maxAmount: { type: Schema.Types.Decimal128, default: null },
  priority: { type: Number, required: true, default: 100, min: 0 },
  currency: { type: String, required: true, default: 'INR' },
  status: {
    type: String,
    enum: Object.values(RecordStatus),
    default: RecordStatus.Active,
    required: true,
  },
});

applyBaseSchema(approvalMatrixSchema);

approvalMatrixSchema.index({ company: 1, branch: 1, department: 1, status: 1, priority: 1 });
approvalMatrixSchema.index({ director1: 1 });
approvalMatrixSchema.index({ director2: 1 });
approvalMatrixSchema.index({ ceo: 1 });

export const ApprovalMatrix = getModel<IApprovalMatrix>('ApprovalMatrix', approvalMatrixSchema);
