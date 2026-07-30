import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';

/**
 * DRAFT -> SUBMITTED (locked) -> SENT_TO_VENDOR -> VENDOR_ACCEPTED/
 * VENDOR_REJECTED, or CANCELLED at any point before VENDOR_ACCEPTED. Once a
 * PO leaves DRAFT it is read-only forever — see `PurchaseOrdersService`'s
 * own doc comment on the "no edit after submit" rule.
 */
export enum PurchaseOrderStatus {
  Draft = 'DRAFT',
  Submitted = 'SUBMITTED',
  SentToVendor = 'SENT_TO_VENDOR',
  VendorAccepted = 'VENDOR_ACCEPTED',
  VendorRejected = 'VENDOR_REJECTED',
  Cancelled = 'CANCELLED',
}

export enum PurchaseOrderSendChannel {
  Email = 'EMAIL',
  Whatsapp = 'WHATSAPP',
}

/** Vendor contact/address exactly as it was at PO creation time — a later edit to the `Vendor` master record must never retroactively change an already-created PO. */
export interface IPurchaseOrderVendorSnapshot {
  companyName: string;
  address: string;
  gstin: string | null;
  contactPerson: string;
  phone: string;
  email: string;
}

const purchaseOrderVendorSnapshotSchema = new Schema<IPurchaseOrderVendorSnapshot>(
  {
    companyName: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    gstin: { type: String, trim: true, default: null },
    contactPerson: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
  },
  { _id: false },
);

/** The formal order sent to the winning vendor once their `Quotation` is FINALIZED — see `PurchaseOrdersService`'s own class doc comment for the full lifecycle. */
export interface IPurchaseOrder extends Document, IBaseDocument {
  poNumber: string;
  /** Indian financial year the PO was raised in, e.g. `"2026-27"` (April–March) — display-only, independent of `Counter`'s calendar-year numbering sequence. */
  financialYear: string;
  poDate: Date;
  quotation: Types.ObjectId;
  requirement: Types.ObjectId;
  vendor: Types.ObjectId;
  vendorSnapshot: IPurchaseOrderVendorSnapshot;
  company: Types.ObjectId;
  branch: Types.ObjectId | null;
  department: Types.ObjectId;
  totalAmount: Types.Decimal128;
  currency: string;
  status: PurchaseOrderStatus;
  deliveryAddress: string | null;
  expectedDeliveryDate: Date | null;
  deliveryTerms: string | null;
  paymentTerms: string | null;
  termsAndConditions: string | null;
  poRemarks: string | null;
  submittedAt: Date | null;
  sentAt: Date | null;
  sentVia: PurchaseOrderSendChannel[];
  /** The generated PO PDF — see `shared/upload/file.model.ts`'s `File`, `fileType: PDF_EXPORT`. */
  pdfFile: Types.ObjectId | null;
  cancelledAt: Date | null;
  cancelledBy: Types.ObjectId | null;
  cancelReason: string | null;
}

const purchaseOrderSchema = new Schema<IPurchaseOrder>({
  ...baseSchemaFields,
  // `immutable: true` on `poNumber`/`quotation`/`requirement`/`vendor` is a
  // schema-level backstop for what the service layer already guarantees by
  // construction (no method ever writes to these after `create()`) — "PO
  // Number must always remain immutable" and "every Purchase Order must
  // permanently store references to Requirement/Quotation/Vendor."
  poNumber: { type: String, required: true, trim: true, unique: true, immutable: true },
  financialYear: { type: String, required: true, trim: true },
  poDate: { type: Date, required: true },
  // Deliberately NOT `unique: true` — a CANCELLED purchase order must not
  // block a brand new one from being generated against the same finalized
  // quotation ("A completely new Purchase Order must be created" after
  // cancellation, with its own new PO number). Uniqueness among *active*
  // (non-cancelled) purchase orders is enforced in
  // `PurchaseOrdersService.createFromQuotation` instead.
  quotation: { type: Schema.Types.ObjectId, ref: 'Quotation', required: true, immutable: true },
  requirement: { type: Schema.Types.ObjectId, ref: 'Requirement', required: true, immutable: true },
  vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, immutable: true },
  vendorSnapshot: { type: purchaseOrderVendorSnapshotSchema, required: true },
  company: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  branch: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  totalAmount: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, default: 'INR' },
  status: {
    type: String,
    enum: Object.values(PurchaseOrderStatus),
    default: PurchaseOrderStatus.Draft,
    required: true,
  },
  deliveryAddress: { type: String, trim: true, default: null },
  expectedDeliveryDate: { type: Date, default: null },
  deliveryTerms: { type: String, trim: true, default: null },
  paymentTerms: { type: String, trim: true, default: null },
  termsAndConditions: { type: String, trim: true, default: null },
  poRemarks: { type: String, trim: true, maxlength: 2000, default: null },
  submittedAt: { type: Date, default: null },
  sentAt: { type: Date, default: null },
  sentVia: { type: [String], enum: Object.values(PurchaseOrderSendChannel), default: [] },
  pdfFile: { type: Schema.Types.ObjectId, ref: 'File', default: null },
  cancelledAt: { type: Date, default: null },
  cancelledBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  cancelReason: { type: String, trim: true, default: null },
});

applyBaseSchema(purchaseOrderSchema);

purchaseOrderSchema.pre('validate', function checkCancelReason() {
  if (this.status === PurchaseOrderStatus.Cancelled && !this.cancelReason) {
    this.invalidate('cancelReason', 'cancelReason is required when status is CANCELLED');
  }
});

purchaseOrderSchema.index({ quotation: 1, status: 1 });
purchaseOrderSchema.index({ vendor: 1, status: 1 });
purchaseOrderSchema.index({ department: 1, status: 1, createdAt: -1 });
purchaseOrderSchema.index({ createdBy: 1, createdAt: -1 });

export const PurchaseOrder = getModel<IPurchaseOrder>('PurchaseOrder', purchaseOrderSchema);
