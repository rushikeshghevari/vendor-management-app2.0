import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { GrnController } from './grn.controller';
import {
  createGrnSchema,
  grnIdParamSchema,
  grnListQuerySchema,
  purchaseOrderIdParamSchema,
  rejectGrnSchema,
  verifyGrnSchema,
} from './grn.validation';

/**
 * Grn module — routes, mounted at `/api/v1/grn`.
 *
 * `grn:create` gates the one creation path (Department User only — "only
 * the purchase order's creator can record a GRN against it," enforced
 * again inside the service). `grn:verify` gates Accounts' decision
 * (verify/reject). Every other role gets `grn:read` only.
 */
const router = Router();
const controller = new GrnController();

router.get(
  '/eligibility/:purchaseOrderId',
  requireAuth,
  requirePermission('grn:create'),
  validate({ params: purchaseOrderIdParamSchema }),
  asyncHandler(controller.checkEligibility),
);

router.post(
  '/from-purchase-order/:purchaseOrderId',
  requireAuth,
  requirePermission('grn:create'),
  validate({ params: purchaseOrderIdParamSchema, body: createGrnSchema }),
  asyncHandler(controller.create),
);

router.get(
  '/',
  requireAuth,
  requirePermission('grn:read'),
  validate({ query: grnListQuerySchema }),
  asyncHandler(controller.list),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('grn:read'),
  validate({ params: grnIdParamSchema }),
  asyncHandler(controller.getById),
);

router.post(
  '/:id/verify',
  requireAuth,
  requirePermission('grn:verify'),
  validate({ params: grnIdParamSchema, body: verifyGrnSchema }),
  asyncHandler(controller.verify),
);

router.post(
  '/:id/reject',
  requireAuth,
  requirePermission('grn:verify'),
  validate({ params: grnIdParamSchema, body: rejectGrnSchema }),
  asyncHandler(controller.reject),
);

router.get(
  '/:id/activity',
  requireAuth,
  requirePermission('grn:read'),
  validate({ params: grnIdParamSchema }),
  asyncHandler(controller.getActivity),
);

export default router;
