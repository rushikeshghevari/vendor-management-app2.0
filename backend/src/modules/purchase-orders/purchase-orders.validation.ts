import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { PurchaseOrderSendChannel, PurchaseOrderStatus } from './purchase-orders.model';
import { PURCHASE_ORDER_SORTABLE_FIELDS } from './purchase-orders.constants';

/**
 * Purchase Orders module — request validation schemas.
 */

export const purchaseOrderIdParamSchema = z.object({
  id: objectIdSchema,
});

export const quotationIdParamSchema = z.object({
  quotationId: objectIdSchema,
});

export const purchaseOrderListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(PurchaseOrderStatus).optional(),
  department: objectIdSchema.optional(),
  vendor: objectIdSchema.optional(),
  requirement: objectIdSchema.optional(),
  sortBy: z.enum(PURCHASE_ORDER_SORTABLE_FIELDS).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * `POST /purchase-orders/from-quotation/:quotationId` — everything else
 * (vendor, items, pricing, delivery/payment terms) is auto-copied from the
 * finalized quotation; only genuinely PO-specific fields can be supplied
 * up front, and even those stay editable later while still DRAFT via
 * `updatePurchaseOrderDraftSchema`.
 */
export const createPurchaseOrderFromQuotationSchema = z.object({
  deliveryAddress: z.string().trim().max(1000).nullable().optional(),
  expectedDeliveryDate: z.coerce.date().nullable().optional(),
});

/**
 * `PATCH /purchase-orders/:id` — DRAFT-only. Deliberately excludes vendor/
 * items/pricing/requirement/quotation — "Do not allow changing these
 * references after Purchase Order submission," and in this system they're
 * never editable at all, not even pre-submission, since they're always the
 * finalized quotation's own auto-copied data (see class doc comment on
 * `PurchaseOrdersService`).
 */
export const updatePurchaseOrderDraftSchema = z.object({
  deliveryAddress: z.string().trim().max(1000).nullable().optional(),
  expectedDeliveryDate: z.coerce.date().nullable().optional(),
  deliveryTerms: z.string().trim().max(1000).nullable().optional(),
  paymentTerms: z.string().trim().max(1000).nullable().optional(),
  termsAndConditions: z.string().trim().max(2000).nullable().optional(),
  poRemarks: z.string().trim().max(2000).nullable().optional(),
});

export const sendPurchaseOrderSchema = z.object({
  channels: z.array(z.enum(PurchaseOrderSendChannel)).min(1, 'Select at least one channel'),
});

export const cancelPurchaseOrderSchema = z.object({
  reason: z.string().trim().min(1, 'A reason is required to cancel a purchase order').max(1000),
});

export type PurchaseOrderIdParam = z.infer<typeof purchaseOrderIdParamSchema>;
export type QuotationIdParam = z.infer<typeof quotationIdParamSchema>;
export type PurchaseOrderListQuery = z.infer<typeof purchaseOrderListQuerySchema>;
export type CreatePurchaseOrderFromQuotationInput = z.infer<typeof createPurchaseOrderFromQuotationSchema>;
export type UpdatePurchaseOrderDraftInput = z.infer<typeof updatePurchaseOrderDraftSchema>;
export type SendPurchaseOrderInput = z.infer<typeof sendPurchaseOrderSchema>;
export type CancelPurchaseOrderInput = z.infer<typeof cancelPurchaseOrderSchema>;
