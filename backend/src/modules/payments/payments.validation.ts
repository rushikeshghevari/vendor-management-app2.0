import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { PaymentMethod, PaymentStatus } from './payments.model';
import { PAYMENT_SORTABLE_FIELDS } from './payments.constants';

/**
 * Payments module — request validation schemas.
 */

export const paymentIdParamSchema = z.object({
  id: objectIdSchema,
});

export const invoiceIdParamSchema = z.object({
  invoiceId: objectIdSchema,
});

export const paymentListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(PaymentStatus).optional(),
  purchaseOrder: objectIdSchema.optional(),
  vendor: objectIdSchema.optional(),
  invoice: objectIdSchema.optional(),
  sortBy: z.enum(PAYMENT_SORTABLE_FIELDS).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/** `POST /payments/from-invoice/:invoiceId` (multipart) — `amount`/`currency`/`vendor`/`purchaseOrder` are all resolved server-side from the invoice, never taken from client input. */
export const createPaymentSchema = z.object({
  paymentMethod: z.enum(PaymentMethod),
  transactionReference: z.string().trim().min(1, 'UTR / transaction number is required').max(100),
  paymentDate: z.coerce.date(),
  remarks: z.string().trim().max(1000).nullable().optional(),
});

export type PaymentIdParam = z.infer<typeof paymentIdParamSchema>;
export type InvoiceIdParam = z.infer<typeof invoiceIdParamSchema>;
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
