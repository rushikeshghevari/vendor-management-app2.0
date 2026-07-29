import { Schema, model, models, type Document, type Model, type Types } from 'mongoose';

/**
 * Generic lifecycle status for master/reference collections with no
 * domain-specific workflow of their own (Company, Branch, Role,
 * Permission, Counter, Setting, File, ...). Entities with a real business
 * lifecycle (Requirement, Quotation, PurchaseOrder, ...) define their own
 * `status` enum instead — every schema has a `status` field, but not
 * every schema shares this particular enum.
 */
export enum RecordStatus {
  Active = 'ACTIVE',
  Inactive = 'INACTIVE',
  Archived = 'ARCHIVED',
}

/** `status` for append-only, log-style collections (AuditLog, ActivityLog, ApprovalHistory). */
export enum LogStatus {
  Success = 'SUCCESS',
  Failure = 'FAILURE',
}

/**
 * Every model name that can appear on the receiving end of a polymorphic
 * `refPath` reference (File, Notification, ActivityLog, AuditLog,
 * ApprovalHistory). Values must exactly match each model's registered
 * name — see `getModel` below.
 */
export enum EntityType {
  User = 'User',
  Company = 'Company',
  Branch = 'Branch',
  Department = 'Department',
  Role = 'Role',
  Permission = 'Permission',
  ApprovalMatrix = 'ApprovalMatrix',
  Vendor = 'Vendor',
  VendorSubmission = 'VendorSubmission',
  VendorDocument = 'VendorDocument',
  Requirement = 'Requirement',
  RequirementItem = 'RequirementItem',
  Quotation = 'Quotation',
  QuotationItem = 'QuotationItem',
  QuotationComparison = 'QuotationComparison',
  QuotationAttachment = 'QuotationAttachment',
  PurchaseOrder = 'PurchaseOrder',
  PurchaseOrderItem = 'PurchaseOrderItem',
  Grn = 'Grn',
  Invoice = 'Invoice',
  Payment = 'Payment',
  Notification = 'Notification',
  UserDevice = 'UserDevice',
  Setting = 'Setting',
  File = 'File',
  ApprovalHistory = 'ApprovalHistory',
}

/**
 * Fields every schema in this system must carry (audit actor trail, soft
 * delete, optimistic version). `status` and `createdAt`/`updatedAt` are
 * required on every schema too, but live outside this shared block:
 * `status` because its enum is domain-specific per collection,
 * `createdAt`/`updatedAt` because they come from the `timestamps: true`
 * option `applyBaseSchema` sets, not a literal field definition here.
 */
export interface IBaseDocument {
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedBy: Types.ObjectId | null;
  deletedAt: Date | null;
  isDeleted: boolean;
  remarks?: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export const baseSchemaFields = {
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  deletedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  deletedAt: { type: Date, default: null },
  isDeleted: { type: Boolean, default: false, index: true },
  remarks: { type: String, trim: true, maxlength: 1000 },
  version: { type: Number, default: 1, min: 1 },
} as const;

/**
 * Shared shape for the polymorphic `(entityType, entityId)` pair used by
 * `File`, `Notification`, `ActivityLog`, `AuditLog`, and `ApprovalHistory`
 * to point at an arbitrary document elsewhere in the system.
 */
export const polymorphicEntityFields = {
  entityType: { type: String, enum: Object.values(EntityType), required: true },
  entityId: { type: Schema.Types.ObjectId, required: true, refPath: 'entityType' },
} as const;

/** Shared postal address shape — used by `Company`, `Branch`, and `Vendor`. */
export interface IAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
}

export const addressSchemaFields = {
  line1: { type: String, required: true, trim: true },
  line2: { type: String, trim: true },
  city: { type: String, required: true, trim: true },
  state: { type: String, required: true, trim: true },
  country: { type: String, required: true, trim: true, default: 'India' },
  pincode: { type: String, required: true, trim: true, match: /^[0-9]{6}$/ },
} as const;

/** Compiled, reusable sub-schema for nested `address` paths (`{ type: addressSchema, default: null }`). */
export const addressSchema = new Schema<IAddress>(addressSchemaFields, { _id: false });

/** `PENDING` → `APPROVED`/`REJECTED` action taken by one approver on one document. */
export enum ApprovalActionStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
}

/** Shared shape for a single approver's decision — used by `Requirement.hodApproval` and `Quotation.approvals.{director1,director2,ceo}`. */
export interface IApprovalAction {
  status: ApprovalActionStatus;
  user: Types.ObjectId | null;
  remarks: string | null;
  actionedAt: Date | null;
}

export const approvalActionSchemaFields = {
  status: {
    type: String,
    enum: Object.values(ApprovalActionStatus),
    default: ApprovalActionStatus.Pending,
  },
  user: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  remarks: { type: String, trim: true, default: null },
  actionedAt: { type: Date, default: null },
} as const;

export const approvalActionSchema = new Schema<IApprovalAction>(approvalActionSchemaFields, {
  _id: false,
});

// `Schema`'s trailing generic parameters (Model/instance-methods/query-helpers/
// virtuals/statics/options) are pinned to `any` in this utility's signature
// on purpose: Mongoose 9 computes each concrete schema's own version of
// those parameters from the plain field-definition object passed to
// `new Schema<T>({...})`, and that computed type is never structurally
// identical to one re-derived from a bare `Schema<T>` parameter type, even
// though both describe the same schema. Pinning T (the actual document
// shape) is what matters for safety here; the rest would only produce
// false-positive mismatches.
//
// T itself is constrained to `Document<unknown>` rather than bare
// `Document` (which defaults its `_id` type param to `Types.ObjectId`) so
// this also accepts documents with a non-ObjectId `_id` — e.g.
// `ICounter`'s intentional `_id: string`. `unknown` accepts any concrete
// `_id` type here without needing a second explicit `any`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySchema<T extends Document<unknown>> = Schema<T, any, any, any, any, any, any>;

/**
 * Sets the shared schema *options* and version-bump hook. The base
 * *fields* themselves (`baseSchemaFields`) are NOT added here via
 * `Schema#add()` — that method's Mongoose 9 typings can't be bridged
 * through a generic `T` without false-positive structural mismatches (a
 * well-known rough edge, unlike the primary, thoroughly-typed
 * `new Schema<T>({...})` constructor path). Instead every model spreads
 * `...baseSchemaFields` directly into its own constructor call
 * (`new Schema<IX>({ ...baseSchemaFields, field1: {...}, ... })`), which
 * type-checks cleanly because it's checked against the concrete `T` at
 * that call site, then calls this function for the rest.
 *
 * Disables Mongoose's own `__v` (`versionKey: false`) in favor of the
 * explicit `version` field, which increments on every update via the
 * `pre('save')` hook here rather than Mongoose's internal counter —
 * carrying both would be a redundant, confusing second source of truth.
 *
 * Note on `pre('save')`: Mongoose 7+ dropped the old `next()`-callback
 * hook style — a pre-hook now just returns (or returns a Promise) and
 * skips the `next` parameter entirely.
 */
export function applyBaseSchema<T extends Document<unknown>>(schema: AnySchema<T>): void {
  schema.set('timestamps', true);
  schema.set('versionKey', false);

  // `this` is annotated explicitly (rather than inferred from `schema`'s
  // necessarily-loose generic type above) so the calls below resolve to
  // Document's real, concretely-typed instance methods instead of `any`.
  schema.pre('save', function preSaveBumpVersion(this: Document<unknown> & { version: number }) {
    if (!this.isNew && this.isModified()) {
      this.version += 1;
    }
  });
}

/**
 * Prevents `OverwriteModelError` under `tsx watch` hot-reload by reusing
 * an already-compiled model instead of calling `model()` a second time
 * for the same name. `M` defaults to the plain `Model<T>` but can be a
 * custom model interface (e.g. `ICounterModel`) for schemas that declare
 * static methods.
 */
export function getModel<T extends Document<unknown>, M extends Model<T> = Model<T>>(
  name: string,
  schema: AnySchema<T>,
): M {
  return (models[name] as M | undefined) ?? model<T, M>(name, schema);
}
