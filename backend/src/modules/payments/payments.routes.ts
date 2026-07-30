import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { uploadMultiple } from '@middlewares/upload.middleware';
import { PaymentsController } from './payments.controller';
import { MAX_PAYMENT_PROOF_FILES, PAYMENT_PROOF_FIELD_NAME } from './payments.constants';
import { createPaymentSchema, invoiceIdParamSchema, paymentIdParamSchema, paymentListQuerySchema } from './payments.validation';

/**
 * Payments module — routes, mounted at `/api/v1/payments`.
 *
 * `payments:create` gates recording a payment (Payment Department only —
 * "PENDING," money already sent, not yet confirmed). `payments:release`
 * gates the "Payment Successful" step, which also calls
 * `InvoicesService.markPaid()`. Every other role with `payments:read`
 * (Accounts, CEO) is read-only.
 */
const router = Router();
const controller = new PaymentsController();
const uploadProof = uploadMultiple(PAYMENT_PROOF_FIELD_NAME, MAX_PAYMENT_PROOF_FILES);

router.get(
  '/eligibility/:invoiceId',
  requireAuth,
  requirePermission('payments:create'),
  validate({ params: invoiceIdParamSchema }),
  asyncHandler(controller.checkEligibility),
);

router.post(
  '/from-invoice/:invoiceId',
  requireAuth,
  requirePermission('payments:create'),
  uploadProof,
  validate({ params: invoiceIdParamSchema, body: createPaymentSchema }),
  asyncHandler(controller.create),
);

router.get(
  '/',
  requireAuth,
  requirePermission('payments:read'),
  validate({ query: paymentListQuerySchema }),
  asyncHandler(controller.list),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('payments:read'),
  validate({ params: paymentIdParamSchema }),
  asyncHandler(controller.getById),
);

router.post(
  '/:id/release',
  requireAuth,
  requirePermission('payments:release'),
  validate({ params: paymentIdParamSchema }),
  asyncHandler(controller.release),
);

router.get(
  '/:id/activity',
  requireAuth,
  requirePermission('payments:read'),
  validate({ params: paymentIdParamSchema }),
  asyncHandler(controller.getActivity),
);

export default router;
