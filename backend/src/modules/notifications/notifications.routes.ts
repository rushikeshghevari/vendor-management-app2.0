import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { NotificationsController } from './notifications.controller';
import {
  notificationIdParamSchema,
  notificationListQuerySchema,
  registerDeviceSchema,
  unregisterDeviceSchema,
} from './notifications.validation';

/**
 * Notifications module — routes, mounted at `/api/v1/notifications` (see
 * `modules/index.ts`). Every route is self-scoped (`req.user.id`) — there
 * is no admin endpoint here to read or manage another user's notifications
 * or devices, so device register/unregister only require `requireAuth`
 * (like `/auth/logout`), while reading/marking-read notifications also
 * require `notifications:read` (granted to every role — see
 * `database/seed/seedConstants.ts` -> `ROLE_PERMISSION_MAP`) to keep that
 * pre-seeded permission meaningful. There is deliberately no route here
 * for *sending* a notification directly — `notifications:send` is reserved
 * for a future admin-broadcast feature; today, sending only ever happens
 * as a side effect of another module's own action, via
 * `NotificationsService`'s `notify*` methods.
 */
const router = Router();
const controller = new NotificationsController();

router.post(
  '/register-device',
  requireAuth,
  validate({ body: registerDeviceSchema }),
  asyncHandler(controller.registerDevice),
);

router.delete(
  '/unregister-device',
  requireAuth,
  validate({ body: unregisterDeviceSchema }),
  asyncHandler(controller.unregisterDevice),
);

router.get(
  '/',
  requireAuth,
  requirePermission('notifications:read'),
  validate({ query: notificationListQuerySchema }),
  asyncHandler(controller.list),
);

router.patch(
  '/read-all',
  requireAuth,
  requirePermission('notifications:read'),
  asyncHandler(controller.markAllRead),
);

router.patch(
  '/:id/read',
  requireAuth,
  requirePermission('notifications:read'),
  validate({ params: notificationIdParamSchema }),
  asyncHandler(controller.markRead),
);

export default router;
