import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { VendorDocumentType } from './vendor-document.model';
import { VendorStatus, VendorType } from './vendors.model';
import { VENDOR_SORTABLE_FIELDS } from './vendors.constants';

/**
 * Vendors module — request validation schemas. Field-level formats mirror
 * `vendors.model.ts`'s own Mongoose validators exactly, so a malformed
 * GSTIN/PAN/mobile/pincode/IFSC is rejected with a clear 400 at the
 * request boundary instead of surfacing as an opaque Mongoose
 * `ValidationError` from deeper in the stack.
 */

export const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN')
  .nullable()
  .optional();

export const panSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN')
  .nullable()
  .optional();

export const mobileSchema = z.string().trim().regex(/^[0-9]{10}$/, 'Must be a 10-digit mobile number');
const pincodeSchema = z.string().trim().regex(/^[0-9]{6}$/, 'Must be a 6-digit pincode');
export const ifscSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code')
  .nullable()
  .optional();

export const createVendorSchema = z.object({
  companyName: z.string().trim().min(2).max(200),
  legalName: z.string().trim().min(2).max(200),
  gstin: gstinSchema,
  pan: panSchema,
  msmeNumber: z.string().trim().nullable().optional(),
  cin: z.string().trim().nullable().optional(),
  category: z.array(z.string().trim().min(1)).optional(),
  vendorType: z.enum(VendorType).optional(),
  contactPerson: z.string().trim().min(2).max(100),
  mobileNumber: mobileSchema,
  alternateMobile: mobileSchema.nullable().optional(),
  email: z.email(),
  alternateEmail: z.email().nullable().optional(),
  website: z.string().trim().nullable().optional(),
  address: z.string().trim().min(2),
  city: z.string().trim().min(1),
  district: z.string().trim().nullable().optional(),
  state: z.string().trim().min(1),
  country: z.string().trim().optional(),
  pincode: pincodeSchema,
  bankName: z.string().trim().nullable().optional(),
  bankBranchName: z.string().trim().nullable().optional(),
  accountHolderName: z.string().trim().nullable().optional(),
  accountNumber: z.string().trim().nullable().optional(),
  ifscCode: ifscSchema,
  upiId: z.string().trim().nullable().optional(),
  paymentTerms: z.string().trim().nullable().optional(),
  currency: z.string().trim().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const updateVendorSchema = createVendorSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field must be provided' },
);

export const updateVendorStatusSchema = z
  .object({
    status: z.nativeEnum(VendorStatus),
    blacklistReason: z.string().trim().min(1).nullable().optional(),
  })
  .refine((value) => value.status !== VendorStatus.Blocked || Boolean(value.blacklistReason), {
    message: 'blacklistReason is required when status is BLOCKED',
    path: ['blacklistReason'],
  });

export const uploadVendorDocumentSchema = z.object({
  documentType: z.enum(VendorDocumentType),
  expiryDate: z.coerce.date().nullable().optional(),
});

export const vendorIdParamSchema = z.object({
  id: objectIdSchema,
});

export const vendorDocumentParamSchema = z.object({
  id: objectIdSchema,
  documentId: objectIdSchema,
});

/** Accounts' reject/request-reupload decisions — a reason is mandatory, mirroring `rejectQuotationSchema`. */
export const documentDecisionSchema = z.object({
  remarks: z.string().trim().min(1, 'A reason is required').max(1000),
});


export const vendorListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
  status: z.nativeEnum(VendorStatus).optional(),
  vendorType: z.nativeEnum(VendorType).optional(),
  category: z.string().trim().min(1).optional(),
  sortBy: z.enum(VENDOR_SORTABLE_FIELDS).optional(),
});

export type CreateVendorInput = z.infer<typeof createVendorSchema>;
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>;
export type UpdateVendorStatusInput = z.infer<typeof updateVendorStatusSchema>;
export type UploadVendorDocumentInput = z.infer<typeof uploadVendorDocumentSchema>;
export type VendorIdParam = z.infer<typeof vendorIdParamSchema>;
export type VendorDocumentParam = z.infer<typeof vendorDocumentParamSchema>;
export type DocumentDecisionInput = z.infer<typeof documentDecisionSchema>;
export type VendorListQuery = z.infer<typeof vendorListQuerySchema>;
