import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requireAnyPermission, requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { uploadSingle } from '@middlewares/upload.middleware';
import { VendorsController } from './vendors.controller';
import {
  createVendorSchema,
  documentDecisionSchema,
  updateVendorSchema,
  updateVendorStatusSchema,
  uploadVendorDocumentSchema,
  vendorDocumentParamSchema,
  vendorIdParamSchema,
  vendorListQuerySchema,
} from './vendors.validation';
import { vendorOnboardingCheckExistingSchema } from './vendor-onboarding.validation';

/**
 * Vendors module — routes, mounted at `/api/v1/vendors` (see
 * `modules/index.ts`). `vendors:create`/`vendors:read`/`vendors:approve`/
 * `vendors:blacklist` already existed in the permission seed before this
 * module had routes — `vendors:approve` gates every status transition
 * except into `BLACKLISTED`, which requires the more specific
 * `vendors:blacklist` instead (checked here, not just left to
 * `updateStatus`'s own blacklist-reason validation). The public,
 * unauthenticated vendor-portal routes live in `vendor-portal.routes.ts`,
 * mounted separately — nothing here is reachable without `requireAuth`.
 */
const router = Router();
const controller = new VendorsController();

router.get(
  '/',
  requireAuth,
  requirePermission('vendors:read'),
  validate({ query: vendorListQuerySchema }),
  asyncHandler(controller.list),
);

router.post(
  '/check-existing',
  requireAuth,
  requireAnyPermission('vendors:read', 'quotations:upload', 'quotations:read'),
  validate({ body: vendorOnboardingCheckExistingSchema }),
  asyncHandler(controller.checkExisting),
);

router.get(
  '/submissions/pending',
  requireAuth,
  requirePermission('vendors:read'),
  asyncHandler(controller.getPendingSubmissions),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('vendors:read'),
  validate({ params: vendorIdParamSchema }),
  asyncHandler(controller.getById),
);

router.post(
  '/:id/invite',
  requireAuth,
  requirePermission('vendors:invite'),
  validate({ params: vendorIdParamSchema }),
  asyncHandler(controller.invite),
);

router.post(
  '/',
  requireAuth,
  requirePermission('vendors:create'),
  validate({ body: createVendorSchema }),
  asyncHandler(controller.create),
);

router.put(
  '/:id',
  requireAuth,
  requirePermission('vendors:create'),
  validate({ params: vendorIdParamSchema, body: updateVendorSchema }),
  asyncHandler(controller.update),
);

router.patch(
  '/:id/status',
  requireAuth,
  (req, res, next) => {
    const nextStatus = (req.body as { status?: string }).status;
    const required = nextStatus === 'BLOCKED' ? 'vendors:blacklist' : 'vendors:approve';
    requirePermission(required)(req, res, next);
  },
  validate({ params: vendorIdParamSchema, body: updateVendorStatusSchema }),
  asyncHandler(controller.updateStatus),
);


router.get(
  '/:id/documents',
  requireAuth,
  requirePermission('vendors:read'),
  validate({ params: vendorIdParamSchema }),
  asyncHandler(controller.listDocuments),
);

router.post(
  '/:id/documents',
  requireAuth,
  requirePermission('vendors:create'),
  uploadSingle('file'),
  validate({ params: vendorIdParamSchema, body: uploadVendorDocumentSchema }),
  asyncHandler(controller.uploadDocument),
);

router.post(
  '/:id/documents/:documentId/verify',
  requireAuth,
  requirePermission('vendors:approve'),
  validate({ params: vendorDocumentParamSchema }),
  asyncHandler(controller.verifyDocument),
);

router.post(
  '/:id/documents/:documentId/reject',
  requireAuth,
  requirePermission('vendors:approve'),
  validate({ params: vendorDocumentParamSchema, body: documentDecisionSchema }),
  asyncHandler(controller.rejectDocument),
);

router.post(
  '/:id/documents/:documentId/request-reupload',
  requireAuth,
  requirePermission('vendors:approve'),
  validate({ params: vendorDocumentParamSchema, body: documentDecisionSchema }),
  asyncHandler(controller.requestDocumentReupload),
);

router.delete(
  '/:id/documents/:documentId',
  requireAuth,
  requirePermission('vendors:create'),
  validate({ params: vendorDocumentParamSchema }),
  asyncHandler(controller.deleteDocument),
);

router.post(
  '/:id/approve-onboarding',
  requireAuth,
  requirePermission('vendors:approve'),
  validate({ params: vendorIdParamSchema }),
  asyncHandler(controller.approveOnboarding),
);

router.post(
  '/:id/reject-onboarding',
  requireAuth,
  requirePermission('vendors:approve'),
  validate({ params: vendorIdParamSchema }),
  asyncHandler(controller.rejectOnboarding),
);

router.post(
  '/:id/request-changes',
  requireAuth,
  requirePermission('vendors:approve'),
  validate({ params: vendorIdParamSchema }),
  asyncHandler(controller.requestChanges),
);

export default router;
