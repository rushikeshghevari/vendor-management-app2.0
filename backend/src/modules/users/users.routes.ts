import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { UsersController } from './users.controller';
import {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
  userListQuerySchema,
} from './users.validation';

/**
 * Users module — routes, mounted at `/api/v1/users` (see `modules/index.ts`).
 * Read access is broad (every role gets `users:read`); create/update/
 * reset-password are Super Admin + CEO only — see the `users:*` entries in
 * `database/seed/seedConstants.ts` → `ROLE_PERMISSION_MAP`. There is
 * deliberately no hard-delete route — `PATCH /:id/status` is the only
 * removal path (soft status).
 *
 * `/roles` is registered before `/:id` so Express doesn't match "roles" as
 * an `:id` param.
 */
const router = Router();
const controller = new UsersController();

router.get('/', requireAuth, requirePermission('users:read'), validate({ query: userListQuerySchema }), asyncHandler(controller.list));

router.get(
  '/roles',
  requireAuth,
  requirePermission('users:read'),
  asyncHandler(controller.listRoles),
);

router.get(
  '/:id',
  requireAuth,
  requirePermission('users:read'),
  validate({ params: userIdParamSchema }),
  asyncHandler(controller.getById),
);

router.post(
  '/',
  requireAuth,
  requirePermission('users:create'),
  validate({ body: createUserSchema }),
  asyncHandler(controller.create),
);

router.put(
  '/:id',
  requireAuth,
  requirePermission('users:update'),
  validate({ params: userIdParamSchema, body: updateUserSchema }),
  asyncHandler(controller.update),
);

router.patch(
  '/:id/status',
  requireAuth,
  requirePermission('users:update'),
  validate({ params: userIdParamSchema, body: updateUserStatusSchema }),
  asyncHandler(controller.updateStatus),
);

router.post(
  '/:id/reset-password',
  requireAuth,
  requirePermission('users:update'),
  validate({ params: userIdParamSchema }),
  asyncHandler(controller.resetPassword),
);

export default router;
