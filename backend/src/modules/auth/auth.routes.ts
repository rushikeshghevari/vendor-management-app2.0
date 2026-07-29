import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { validate } from '@middlewares/validate.middleware';
import { requireAuth } from '@middlewares/auth.middleware';
import { authRateLimiter } from '@middlewares/rateLimit.middleware';
import { AuthController } from './auth.controller';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  resetPasswordSchema,
} from './auth.validation';

/**
 * Auth module — routes, mounted at `/api/v1/auth` (see `modules/index.ts`).
 */
const router = Router();
const controller = new AuthController();

router.post('/login', authRateLimiter, validate({ body: loginSchema }), asyncHandler(controller.login));
router.post('/refresh', validate({ body: refreshSchema }), asyncHandler(controller.refresh));
router.post(
  '/logout',
  requireAuth,
  validate({ body: logoutSchema }),
  asyncHandler(controller.logout),
);
router.post(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  asyncHandler(controller.changePassword),
);
router.post(
  '/forgot-password',
  authRateLimiter,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(controller.forgotPassword),
);
router.post(
  '/reset-password',
  authRateLimiter,
  validate({ body: resetPasswordSchema }),
  asyncHandler(controller.resetPassword),
);
router.get('/me', requireAuth, asyncHandler(controller.me));

export default router;
