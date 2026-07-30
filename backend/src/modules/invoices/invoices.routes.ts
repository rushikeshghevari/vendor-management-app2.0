import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { InvoicesController } from './invoices.controller';
import {
  createInvoiceSchema,
  grnIdParamSchema,
  invoiceIdParamSchema,
  invoiceListQuerySchema,
  rejectInvoiceSchema,
  verifyInvoiceSchema,
} from './invoices.validation';

/**
 * Invoices module — routes, mounted at `/api/v1/invoices`.
 *
 * `invoices:create`/`:submit` gate Department User's own two actions —
 * only the purchase order's creator (enforced again inside the service).
 * `invoices:verify` gates Accounts' decision (verify/reject). Every other
 * role (Payment, CEO) gets `invoices:read` only.
 */
const router = Router();
const controller = new InvoicesController();

router.get(
  '/eligibility/:grnId',
  requireAuth,
  requirePermission('invoices:create'),
  validate({ params: grnIdParamSchema }),
  asyncHandler(controller.checkEligibility),
);

router.post(
  '/from-grn/:grnId',
  requireAuth,
  requirePermission('invoices:create'),
  validate({ params: grnIdParamSchema, body: createInvoiceSchema }),
  asyncHandler(controller.create),
);

router.get(
  '/',
  requireAuth,
  requirePermission('invoices:read'),
  validate({ query: invoiceListQuerySchema }),
  asyncHandler(controller.list),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('invoices:read'),
  validate({ params: invoiceIdParamSchema }),
  asyncHandler(controller.getById),
);

router.post(
  '/:id/submit',
  requireAuth,
  requirePermission('invoices:submit'),
  validate({ params: invoiceIdParamSchema }),
  asyncHandler(controller.submit),
);

router.post(
  '/:id/verify',
  requireAuth,
  requirePermission('invoices:verify'),
  validate({ params: invoiceIdParamSchema, body: verifyInvoiceSchema }),
  asyncHandler(controller.verify),
);

router.post(
  '/:id/reject',
  requireAuth,
  requirePermission('invoices:verify'),
  validate({ params: invoiceIdParamSchema, body: rejectInvoiceSchema }),
  asyncHandler(controller.reject),
);

router.get(
  '/:id/activity',
  requireAuth,
  requirePermission('invoices:read'),
  validate({ params: invoiceIdParamSchema }),
  asyncHandler(controller.getActivity),
);

export default router;
