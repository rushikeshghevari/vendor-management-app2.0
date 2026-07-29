import { Router } from 'express';
import { authRouter } from './auth';
import { departmentsRouter } from './departments';
import { usersRouter } from './users';
import { requirementsRouter } from './requirements';
import { quotationsRouter } from './quotations';
import { directorRouter } from './director';
import { vendorsRouter } from './vendors';
import { purchaseOrdersRouter } from './purchase-orders';
import { grnRouter } from './grn';
import { invoicesRouter } from './invoices';
import { accountsRouter } from './accounts';
import { paymentsRouter } from './payments';
import { dashboardRouter } from './dashboard';
import { reportsRouter } from './reports';
import { notificationsRouter } from './notifications';
import { settingsRouter } from './settings';

import { vendorPortalRouter } from './vendors/vendor-portal.routes';

/**
 * Aggregates every feature module's router under its own base path and
 * mounts the result once in `app.ts` (`app.use(env.API_PREFIX, moduleRouter)`).
 * Adding a new module means adding one line here — nothing else in the
 * app bootstrap changes.
 */
export const moduleRouter = Router();

moduleRouter.use('/auth', authRouter);
moduleRouter.use('/departments', departmentsRouter);
moduleRouter.use('/users', usersRouter);
moduleRouter.use('/requirements', requirementsRouter);
moduleRouter.use('/quotations', quotationsRouter);
moduleRouter.use('/director', directorRouter);
// `vendorAccountRouter` (`register`/`login`/`refresh`/`me`/...) must mount
// before `vendorsRouter` — both share the `/vendors` prefix, and
// `vendorsRouter`'s `GET /:id` would otherwise swallow `GET /vendors/me`
// (Express tries routers in mount order). See `vendor-account.routes.ts`'s
// own doc comment for why this is a sibling router rather than a merge.
moduleRouter.use('/vendors', vendorsRouter);
moduleRouter.use('/vendor-portal', vendorPortalRouter);
moduleRouter.use('/purchase-orders', purchaseOrdersRouter);
moduleRouter.use('/grn', grnRouter);
moduleRouter.use('/invoices', invoicesRouter);
moduleRouter.use('/accounts', accountsRouter);
moduleRouter.use('/payments', paymentsRouter);
moduleRouter.use('/dashboard', dashboardRouter);
moduleRouter.use('/reports', reportsRouter);
moduleRouter.use('/notifications', notificationsRouter);
moduleRouter.use('/settings', settingsRouter);
