import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { DepartmentsController } from './departments.controller';
import {
  createDepartmentSchema,
  departmentIdParamSchema,
  departmentListQuerySchema,
  updateDepartmentSchema,
  updateDepartmentStatusSchema,
} from './departments.validation';

/**
 * Departments module — routes, mounted at `/api/v1/departments` (see
 * `modules/index.ts`). Read access is broad (every role gets
 * `departments:read`); create/update are Super Admin + CEO only — see the
 * `departments:*` entries in `database/seed/seedConstants.ts` →
 * `ROLE_PERMISSION_MAP`. There is deliberately no hard-delete route:
 * departments are deactivated via the status endpoint instead (soft
 * delete), matching `Department.status` having no "deleted" value of its
 * own beyond `INACTIVE`/`ARCHIVED`.
 */
const router = Router();
const controller = new DepartmentsController();

router.get(
  '/',
  requireAuth,
  requirePermission('departments:read'),
  validate({ query: departmentListQuerySchema }),
  asyncHandler(controller.list),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('departments:read'),
  validate({ params: departmentIdParamSchema }),
  asyncHandler(controller.getById),
);

router.post(
  '/',
  requireAuth,
  requirePermission('departments:create'),
  validate({ body: createDepartmentSchema }),
  asyncHandler(controller.create),
);

router.put(
  '/:id',
  requireAuth,
  requirePermission('departments:update'),
  validate({ params: departmentIdParamSchema, body: updateDepartmentSchema }),
  asyncHandler(controller.update),
);

router.patch(
  '/:id/status',
  requireAuth,
  requirePermission('departments:update'),
  validate({ params: departmentIdParamSchema, body: updateDepartmentStatusSchema }),
  asyncHandler(controller.updateStatus),
);

export default router;
