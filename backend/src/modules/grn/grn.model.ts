import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';

export enum GrnStatus {
  Draft = 'DRAFT',
  PendingVerification = 'PENDING_VERIFICATION',
  Verified = 'VERIFIED',
  Rejected = 'REJECTED',
  Closed = 'CLOSED',
}

export enum ItemCondition {
  Good = 'GOOD',
  Damaged = 'DAMAGED',
  PartialDamage = 'PARTIAL_DAMAGE',
}

export interface IGrnItem {
  purchaseOrderItem: Types.ObjectId;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  rejectionReason: string | null;
  unit: string;
  condition: ItemCondition;
  remarks: string | null;
}

const grnItemSchema = new Schema<IGrnItem>(
  {
    purchaseOrderItem: { type: Schema.Types.ObjectId, ref: 'PurchaseOrderItem', required: true },
    orderedQuantity: { type: Number, required: true, min: 0 },
    receivedQuantity: { type: Number, required: true, min: 0 },
    acceptedQuantity: { type: Number, required: true, min: 0 },
    rejectedQuantity: { type: Number, default: 0, min: 0 },
    rejectionReason: { type: String, trim: true, default: null },
    unit: { type: String, required: true, trim: true },
    condition: { type: String, enum: Object.values(ItemCondition), default: ItemCondition.Good },
    remarks: { type: String, trim: true, default: null },
  },
  { _id: false },
);

/** Goods Receipt Note — confirms physical delivery against a `PurchaseOrder`, possibly partial. */
export interface IGrn extends Document, IBaseDocument {
  grnNumber: string;
  purchaseOrder: Types.ObjectId;
  vendor: Types.ObjectId;
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  department: Types.ObjectId;
  receivedBy: Types.ObjectId;
  receivedDate: Date;
  items: IGrnItem[];
  status: GrnStatus;
  verifiedBy: Types.ObjectId | null;
  verifiedAt: Date | null;
  /** Accounts' own note on the verify/reject decision — optional when verifying, required when rejecting (see `checkRejectionRemarks` below). */
  verificationRemarks: string | null;
  attachments: Types.ObjectId[];
  /** Whether this GRN, together with every prior GRN against the same PO, brought all of that PO's items to fully received (`PurchaseOrderItem.pendingQuantity === 0`) — set once, at verification, never retroactively recomputed if a later PO item change would invalidate it (there is none in this system: PO items are immutable after creation). */
  isFullyReceived: boolean;
}

const grnSchema = new Schema<IGrn>({
  ...baseSchemaFields,
  grnNumber: { type: String, required: true, trim: true, unique: true, immutable: true },
  purchaseOrder: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, immutable: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  receivedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  receivedDate: { type: Date, required: true },
  items: {
    type: [grnItemSchema],
    required: true,
    validate: {
      validator: (items: IGrnItem[]) => items.length > 0,
      message: 'A GRN must have at least one item',
    },
  },
  status: {
    type: String,
    enum: Object.values(GrnStatus),
    default: GrnStatus.Draft,
    required: true,
  },
  verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  verifiedAt: { type: Date, default: null },
  verificationRemarks: { type: String, trim: true, maxlength: 1000, default: null },
  attachments: [{ type: Schema.Types.ObjectId, ref: 'File' }],
  isFullyReceived: { type: Boolean, default: false },
});

applyBaseSchema(grnSchema);

grnSchema.pre('validate', function checkRejectionReasons() {
  this.items.forEach((item, index) => {
    if (item.rejectedQuantity > 0 && !item.rejectionReason) {
      this.invalidate(
        `items.${index}.rejectionReason`,
        'rejectionReason is required when rejectedQuantity > 0',
      );
    }
  });
  if (this.status === GrnStatus.Rejected && !this.verificationRemarks) {
    this.invalidate('verificationRemarks', 'verificationRemarks is required when status is REJECTED');
  }
});

grnSchema.index({ purchaseOrder: 1 });
grnSchema.index({ vendor: 1, receivedDate: -1 });
grnSchema.index({ status: 1 });

export const Grn = getModel<IGrn>('Grn', grnSchema);
