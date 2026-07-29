import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requireAnyPermission, requirePermission } from '@middlewares/permission.middleware';
import { requireRole } from '@middlewares/role.middleware';
import { Role } from '@shared/constants';
import { validate } from '@middlewares/validate.middleware';
import { uploadMultiple } from '@middlewares/upload.middleware';
import { QuotationsController } from './quotations.controller';
import { MAX_FILES_PER_ATTACHMENT } from './quotations.constants';
import {
  attachmentFileParamSchema,
  attachmentIdParamSchema,
  comparisonQuerySchema,
  createManualQuotationSchema,
  generateVendorLinkSchema,
  linkVendorSchema,
  quotationIdParamSchema,
  quotationListQuerySchema,
  rejectQuotationSchema,
  requirementIdParamSchema,
  saveQuotationFromAttachmentSchema,
  updateQuotationSchema,
  uploadAttachmentSchema,
} from './quotations.validation';

/**
 * Quotations module — routes, mounted at `/api/v1/quotations` (see
 * `modules/index.ts`). Literal-prefixed paths (`/attachments/...`,
 * `/manual`, `/comparison/...`, `/requirements/...`) are declared before
 * the generic `/:id` routes — Express matches path segments in
 * registration order, so `/:id` would otherwise swallow `/manual` as
 * `id: "manual"`.
 *
 * `quotations:upload` gates everything that creates or mutates a single
 * attachment/quotation (upload, file add/delete, re-extract, save, manual
 * entry, edit, vendor link, portal link) — granted to Department User.
 * `quotations:submit` gates the one bulk, requirement-scoped action
 * ("Submit all quotations to the Director") — Department User only.
 * `quotations:select`/`quotations:finalize` gate the Director's decision —
 * "Department Users must NOT select the winning quotation," so neither is
 * ever granted to Department User, only Director1/Director2 (see
 * `database/seed/seedConstants.ts`'s `ROLE_PERMISSION_MAP`).
 * `quotations:read` gates viewing; `quotations:compare` gates the
 * comparison sheet; `quotations:approve`/`quotations:reject` gate the
 * separate, untouched director/CEO decision endpoints.
 */
const router = Router();
const controller = new QuotationsController();

const uploadFiles = uploadMultiple('files', MAX_FILES_PER_ATTACHMENT);

// ---- Attachments (upload / AI review) ------------------------------------

router.post(
  '/attachments',
  requireAuth,
  requirePermission('quotations:upload'),
  uploadFiles,
  validate({ body: uploadAttachmentSchema }),
  asyncHandler(controller.uploadAttachment),
);

router.get(
  '/attachments/:attachmentId',
  requireAuth,
  requirePermission('quotations:read'),
  validate({ params: attachmentIdParamSchema }),
  asyncHandler(controller.getAttachment),
);

router.post(
  '/attachments/:attachmentId/files',
  requireAuth,
  requirePermission('quotations:upload'),
  uploadFiles,
  validate({ params: attachmentIdParamSchema }),
  asyncHandler(controller.addAttachmentFiles),
);

router.delete(
  '/attachments/:attachmentId/files/:fileId',
  requireAuth,
  requirePermission('quotations:upload'),
  validate({ params: attachmentFileParamSchema }),
  asyncHandler(controller.deleteAttachmentFile),
);

router.get(
  '/attachments/:attachmentId/files/:fileId',
  requireAuth,
  requirePermission('quotations:read'),
  validate({ params: attachmentFileParamSchema }),
  asyncHandler(controller.downloadAttachmentFile),
);

router.post(
  '/attachments/:attachmentId/reextract',
  requireAuth,
  requirePermission('quotations:upload'),
  validate({ params: attachmentIdParamSchema }),
  asyncHandler(controller.reextractAttachment),
);

router.post(
  '/attachments/:attachmentId/save',
  requireAuth,
  requirePermission('quotations:upload'),
  validate({ params: attachmentIdParamSchema, body: saveQuotationFromAttachmentSchema }),
  asyncHandler(controller.saveFromAttachment),
);

// ---- Manual entry ---------------------------------------------------------

router.post(
  '/manual',
  requireAuth,
  requirePermission('quotations:upload'),
  validate({ body: createManualQuotationSchema }),
  asyncHandler(controller.createManual),
);

// ---- Submit to Director -----------------------------------------------------

router.post(
  '/requirements/:requirementId/submit',
  requireAuth,
  requirePermission('quotations:submit'),
  validate({ params: requirementIdParamSchema }),
  asyncHandler(controller.submitToDirector),
);

// ---- Comparison -----------------------------------------------------------

router.get(
  '/comparison/:requirementId',
  requireAuth,
  requirePermission('quotations:compare'),
  validate({ params: requirementIdParamSchema, query: comparisonQuerySchema }),
  asyncHandler(controller.getComparison),
);

router.get(
  '/comparison/:requirementId/export',
  requireAuth,
  requirePermission('quotations:compare'),
  validate({ params: requirementIdParamSchema, query: comparisonQuerySchema }),
  asyncHandler(controller.exportComparison),
);

// ---- List / detail / approve / reject -------------------------------------

router.get(
  '/',
  requireAuth,
  requirePermission('quotations:read'),
  validate({ query: quotationListQuerySchema }),
  asyncHandler(controller.list),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('quotations:read'),
  validate({ params: quotationIdParamSchema }),
  asyncHandler(controller.getById),
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission('quotations:upload'),
  validate({ params: quotationIdParamSchema, body: updateQuotationSchema }),
  asyncHandler(controller.update),
);

router.get(
  '/:id/activity',
  requireAuth,
  requirePermission('quotations:read'),
  validate({ params: quotationIdParamSchema }),
  asyncHandler(controller.getActivity),
);

router.post(
  '/:id/approve',
  requireAuth,
  requirePermission('quotations:approve'),
  validate({ params: quotationIdParamSchema }),
  asyncHandler(controller.approve),
);

router.post(
  '/:id/reject',
  requireAuth,
  requirePermission('quotations:reject'),
  validate({ params: quotationIdParamSchema, body: rejectQuotationSchema }),
  asyncHandler(controller.reject),
);

// ---- Select / Finalize / vendor linking / portal link ----------------------
// Select/finalize are the Director's decision — gated by their own
// `quotations:select`/`quotations:finalize` permissions, never
// `quotations:upload`, so Department User (which only has `upload`) cannot
// reach either. Vendor linking/portal link stay on `quotations:upload`,
// unchanged from the original workflow.

router.post(
  '/:id/select',
  requireAuth,
  requirePermission('quotations:select'),
  validate({ params: quotationIdParamSchema }),
  asyncHandler(controller.select),
);

router.post(
  '/:id/finalize',
  requireAuth,
  requirePermission('quotations:finalize'),
  validate({ params: quotationIdParamSchema }),
  asyncHandler(controller.finalize),
);

router.post(
  '/:id/link-vendor',
  requireAuth,
  requirePermission('quotations:upload'),
  validate({ params: quotationIdParamSchema, body: linkVendorSchema }),
  asyncHandler(controller.linkVendor),
);

router.post(
  '/:id/vendor-link',
  requireAuth,
  requireAnyPermission('vendors:invite', 'quotations:upload'),
  validate({ params: quotationIdParamSchema, body: generateVendorLinkSchema }),
  asyncHandler(controller.generateVendorLink),
);

router.post(
  '/:id/portal-link',
  requireAuth,
  requireAnyPermission('vendors:invite', 'quotations:upload'),
  validate({ params: quotationIdParamSchema, body: generateVendorLinkSchema }),
  asyncHandler(controller.generateVendorLink),
);

export default router;
