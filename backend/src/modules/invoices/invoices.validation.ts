import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { InvoiceStatus } from './invoices.model';
import { INVOICE_SORTABLE_FIELDS } from './invoices.constants';

/**
 * Invoices module — request validation schemas.
 */

export const invoiceIdParamSchema = z.object({
  id: objectIdSchema,
});

export const grnIdParamSchema = z.object({
  grnId: objectIdSchema,
});

export const invoiceListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(InvoiceStatus).optional(),
  purchaseOrder: objectIdSchema.optional(),
  vendor: objectIdSchema.optional(),
  department: objectIdSchema.optional(),
  sortBy: z.enum(INVOICE_SORTABLE_FIELDS).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

const invoiceItemInputSchema = z.object({
  purchaseOrderItem: objectIdSchema,
  quantity: z.coerce.number().positive('quantity must be greater than 0'),
});

/** `POST /invoices/from-grn/:grnId` — item name/unit/price/discount/GST are all resolved server-side from the GRN's own purchase order item, never taken from client input; only `quantity` (how much of the remaining verified quantity to invoice now) is client-supplied. */
export const createInvoiceSchema = z
  .object({
    vendorInvoiceNumber: z.string().trim().min(1, "The vendor's invoice number is required").max(100),
    invoiceDate: z.coerce.date(),
    dueDate: z.coerce.date(),
    remarks: z.string().trim().max(1000).nullable().optional(),
    items: z.array(invoiceItemInputSchema).min(1, 'At least one item is required'),
  })
  .refine((v) => v.dueDate >= v.invoiceDate, {
    message: 'dueDate must be on or after invoiceDate',
    path: ['dueDate'],
  });

export const verifyInvoiceSchema = z.object({
  remarks: z.string().trim().max(1000).nullable().optional(),
});

export const rejectInvoiceSchema = z.object({
  reason: z.string().trim().min(1, 'A reason is required to reject an invoice').max(1000),
});

export type InvoiceIdParam = z.infer<typeof invoiceIdParamSchema>;
export type GrnIdParam = z.infer<typeof grnIdParamSchema>;
export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type VerifyInvoiceInput = z.infer<typeof verifyInvoiceSchema>;
export type RejectInvoiceInput = z.infer<typeof rejectInvoiceSchema>;
