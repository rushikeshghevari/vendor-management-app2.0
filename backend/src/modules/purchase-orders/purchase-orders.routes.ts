import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { PurchaseOrdersController } from './purchase-orders.controller';
import {
  cancelPurchaseOrderSchema,
  createPurchaseOrderFromQuotationSchema,
  purchaseOrderIdParamSchema,
  purchaseOrderListQuerySchema,
  quotationIdParamSchema,
  sendPurchaseOrderSchema,
  updatePurchaseOrderDraftSchema,
} from './purchase-orders.validation';

/**
 * Purchase Orders module — routes, mounted at `/api/v1/purchase-orders`.
 *
 * Literal-prefixed paths (`/eligibility/...`, `/from-quotation/...`) are
 * declared before the generic `/:id` routes, same reasoning as
 * `quotations.routes.ts`. `purchase-orders:generate` gates the one
 * creation/edit path (Department User only — "Purchase Order can only be
 * created when Quotation Status = FINALIZED"); `purchase-orders:submit`/
 * `:send`/`:cancel` gate their own one-way actions, all Department User
 * only. Every other role gets `purchase-orders:read` only — "Others: View
 * Only" (see `database/seed/seedConstants.ts`'s `ROLE_PERMISSION_MAP`).
 */
const router = Router();
const controller = new PurchaseOrdersController();

// Gated by `:generate`, not `:read` — this is a pre-create gate, and only
// Department User ever has `purchase-orders:generate` ("only Department
// User can create a Purchase Order"). Keeping every other read-only role
// off this endpoint means `checkEligibility`'s own draft-visibility guard
// never even has to reason about a caller with no legitimate reason to ask.
router.get(
  '/eligibility/:quotationId',
  requireAuth,
  requirePermission('purchase-orders:generate'),
  validate({ params: quotationIdParamSchema }),
  asyncHandler(controller.checkEligibility),
);

router.post(
  '/from-quotation/:quotationId',
  requireAuth,
  requirePermission('purchase-orders:generate'),
  validate({ params: quotationIdParamSchema, body: createPurchaseOrderFromQuotationSchema }),
  asyncHandler(controller.createFromQuotation),
);

router.get(
  '/',
  requireAuth,
  requirePermission('purchase-orders:read'),
  validate({ query: purchaseOrderListQuerySchema }),
  asyncHandler(controller.list),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('purchase-orders:read'),
  validate({ params: purchaseOrderIdParamSchema }),
  asyncHandler(controller.getById),
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission('purchase-orders:generate'),
  validate({ params: purchaseOrderIdParamSchema, body: updatePurchaseOrderDraftSchema }),
  asyncHandler(controller.update),
);

router.post(
  '/:id/submit',
  requireAuth,
  requirePermission('purchase-orders:submit'),
  validate({ params: purchaseOrderIdParamSchema }),
  asyncHandler(controller.submit),
);

router.post(
  '/:id/send',
  requireAuth,
  requirePermission('purchase-orders:send'),
  validate({ params: purchaseOrderIdParamSchema, body: sendPurchaseOrderSchema }),
  asyncHandler(controller.send),
);

router.post(
  '/:id/cancel',
  requireAuth,
  requirePermission('purchase-orders:cancel'),
  validate({ params: purchaseOrderIdParamSchema, body: cancelPurchaseOrderSchema }),
  asyncHandler(controller.cancel),
);

router.get(
  '/:id/activity',
  requireAuth,
  requirePermission('purchase-orders:read'),
  validate({ params: purchaseOrderIdParamSchema }),
  asyncHandler(controller.getActivity),
);

export default router;
