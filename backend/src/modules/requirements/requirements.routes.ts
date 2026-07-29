import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { RequirementsController } from './requirements.controller';
import {
  addRequirementItemSchema,
  createRequirementSchema,
  rejectRequirementSchema,
  requirementIdParamSchema,
  requirementItemParamSchema,
  requirementListQuerySchema,
  updateRequirementItemSchema,
  updateRequirementSchema,
} from './requirements.validation';

/**
 * Requirements module — routes, mounted at `/api/v1/requirements` (see
 * `modules/index.ts`). Permission codes (`requirements:create/read/edit/
 * submit/approve/reject`) all already existed in the seed before this
 * module had routes to attach them to — see `database/seed/
 * seedConstants.ts`'s `ROLE_PERMISSION_MAP` (HOD gets the full set;
 * Department User gets everything except approve/reject, since only the
 * assigned HOD may decide — enforced again at the service layer via
 * `assertPendingApprovalBy`, not just by permission).
 */
const router = Router();
const controller = new RequirementsController();

router.get(
  '/',
  requireAuth,
  requirePermission('requirements:read'),
  validate({ query: requirementListQuerySchema }),
  asyncHandler(controller.list),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('requirements:read'),
  validate({ params: requirementIdParamSchema }),
  asyncHandler(controller.getById),
);

router.post(
  '/',
  requireAuth,
  requirePermission('requirements:create'),
  validate({ body: createRequirementSchema }),
  asyncHandler(controller.create),
);

router.put(
  '/:id',
  requireAuth,
  requirePermission('requirements:edit'),
  validate({ params: requirementIdParamSchema, body: updateRequirementSchema }),
  asyncHandler(controller.update),
);

router.post(
  '/:id/items',
  requireAuth,
  requirePermission('requirements:edit'),
  validate({ params: requirementIdParamSchema, body: addRequirementItemSchema }),
  asyncHandler(controller.addItem),
);

router.put(
  '/:id/items/:itemId',
  requireAuth,
  requirePermission('requirements:edit'),
  validate({ params: requirementItemParamSchema, body: updateRequirementItemSchema }),
  asyncHandler(controller.updateItem),
);

router.delete(
  '/:id/items/:itemId',
  requireAuth,
  requirePermission('requirements:edit'),
  validate({ params: requirementItemParamSchema }),
  asyncHandler(controller.deleteItem),
);

router.post(
  '/:id/submit',
  requireAuth,
  requirePermission('requirements:submit'),
  validate({ params: requirementIdParamSchema }),
  asyncHandler(controller.submit),
);

router.post(
  '/:id/approve',
  requireAuth,
  requirePermission('requirements:approve'),
  validate({ params: requirementIdParamSchema }),
  asyncHandler(controller.approve),
);

router.post(
  '/:id/reject',
  requireAuth,
  requirePermission('requirements:reject'),
  validate({ params: requirementIdParamSchema, body: rejectRequirementSchema }),
  asyncHandler(controller.reject),
);

export default router;
