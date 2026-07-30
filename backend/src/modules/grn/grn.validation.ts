import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { GrnStatus, ItemCondition } from './grn.model';
import { GRN_SORTABLE_FIELDS } from './grn.constants';

/**
 * Grn module — request validation schemas.
 */

export const grnIdParamSchema = z.object({
  id: objectIdSchema,
});

export const purchaseOrderIdParamSchema = z.object({
  purchaseOrderId: objectIdSchema,
});

export const grnListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(GrnStatus).optional(),
  purchaseOrder: objectIdSchema.optional(),
  vendor: objectIdSchema.optional(),
  department: objectIdSchema.optional(),
  sortBy: z.enum(GRN_SORTABLE_FIELDS).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

const grnItemInputSchema = z
  .object({
    purchaseOrderItem: objectIdSchema,
    receivedQuantity: z.coerce.number().positive('receivedQuantity must be greater than 0'),
    acceptedQuantity: z.coerce.number().nonnegative(),
    rejectedQuantity: z.coerce.number().nonnegative().default(0),
    rejectionReason: z.string().trim().max(500).nullable().optional(),
    condition: z.enum(ItemCondition).default(ItemCondition.Good),
    remarks: z.string().trim().max(500).nullable().optional(),
  })
  .refine((v) => v.acceptedQuantity + v.rejectedQuantity === v.receivedQuantity, {
    message: 'acceptedQuantity + rejectedQuantity must equal receivedQuantity',
    path: ['acceptedQuantity'],
  })
  .refine((v) => v.rejectedQuantity === 0 || Boolean(v.rejectionReason?.trim()), {
    message: 'rejectionReason is required when rejectedQuantity > 0',
    path: ['rejectionReason'],
  });

/** `POST /grn/from-purchase-order/:purchaseOrderId` — every item's ordered quantity/unit/name is resolved server-side from the PO's own `PurchaseOrderItem`, never taken from client input. */
export const createGrnSchema = z.object({
  receivedDate: z.coerce.date().default(() => new Date()),
  remarks: z.string().trim().max(1000).nullable().optional(),
  items: z.array(grnItemInputSchema).min(1, 'At least one item is required'),
});

export const verifyGrnSchema = z.object({
  remarks: z.string().trim().max(1000).nullable().optional(),
});

export const rejectGrnSchema = z.object({
  reason: z.string().trim().min(1, 'A reason is required to reject a GRN').max(1000),
});

export type GrnIdParam = z.infer<typeof grnIdParamSchema>;
export type PurchaseOrderIdParam = z.infer<typeof purchaseOrderIdParamSchema>;
export type GrnListQuery = z.infer<typeof grnListQuerySchema>;
export type CreateGrnInput = z.infer<typeof createGrnSchema>;
export type VerifyGrnInput = z.infer<typeof verifyGrnSchema>;
export type RejectGrnInput = z.infer<typeof rejectGrnSchema>;
