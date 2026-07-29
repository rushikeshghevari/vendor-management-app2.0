import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { requireAuth } from '@middlewares/auth.middleware';
import { requirePermission } from '@middlewares/permission.middleware';
import { validate } from '@middlewares/validate.middleware';
import { DashboardController } from './dashboard.controller';
import { pendingRequirementsQuerySchema } from './dashboard.validation';

/**
 * Dashboard module — routes, mounted at `/api/v1/dashboard`.
 *
 * The Director Dashboard endpoints below are gated by `dashboard:director`
 * — granted only to Director1/Director2 (see
 * `database/seed/seedConstants.ts`'s `ROLE_PERMISSION_MAP`) — "Only users
 * with Director permissions can access this dashboard." Deliberately
 * read-only: every action it surfaces (Select/Finalize) already lives on
 * `quotationsRouter` (`quotations:select`/`quotations:finalize`), so this
 * module never duplicates that logic, only aggregates counts/lists on top
 * of it.
 */
const router = Router();
const controller = new DashboardController();

router.get(
  '/director/summary',
  requireAuth,
  requirePermission('dashboard:director'),
  asyncHandler(controller.getDirectorSummary),
);

router.get(
  '/director/pending-requirements',
  requireAuth,
  requirePermission('dashboard:director'),
  validate({ query: pendingRequirementsQuerySchema }),
  asyncHandler(controller.getDirectorPendingRequirements),
);

router.get(
  '/department/summary',
  requireAuth,
  asyncHandler(controller.getDepartmentSummary),
);

router.get(
  '/accounts/summary',
  requireAuth,
  asyncHandler(controller.getAccountsSummary),
);

router.get(
  '/approved-quotations',
  requireAuth,
  asyncHandler(controller.getApprovedQuotations),
);

router.get(
  '/activities',
  requireAuth,
  asyncHandler(controller.getRecentActivities),
);

export default router;
