import { navigationRef } from '@navigation/navigationRef';
import type { EntityType } from '../types/notifications.types';

/** Pushes a screen nested inside `MainStack`. `RootStackParamList`'s `Main: undefined` has no nested-params type for a 2-argument `navigate('Main', { screen, params })` call to check against — like `navigation/navigationRef.ts`'s own `navigateFromHeader`, this casts the whole call away rather than fighting the generic overload's tuple inference. */
function navigateIntoMain(screen: string, params?: Record<string, unknown>): void {
  if (!navigationRef.isReady()) return;
  const navigate = navigationRef.navigate as (name: string, params?: unknown) => void;
  navigate('Main', { screen, params });
}

/**
 * Resolves a tapped notification's `entityType`/`entityId` — delivered as
 * FCM `data` (see `backend/.../notifications.service.ts`'s `deliverPush`)
 * or read straight off an in-app list row — to a real screen.
 *
 * `User` maps to the current user's own `Profile`, not the admin-only
 * `UserDetails` management screen: every wired hook that targets a `User`
 * entity today (`notifyUserCreated`/`notifyPasswordChanged`/
 * `notifyPasswordReset`) sets `entityId` to the *recipient's own* id, i.e.
 * "here's something about your account," which `Profile` (param-less,
 * reads the signed-in user from Redux) answers directly. `Department`,
 * `Quotation`, `PurchaseOrder`, `Grn`, `Invoice`, and `Payment` all point
 * at their real detail screens now. Anything else (including no data at
 * all) falls back to the Notifications list itself rather than a silent
 * no-op tap.
 */
export function navigateToNotificationTarget(data: Record<string, unknown> | undefined): void {
  const entityType = typeof data?.entityType === 'string' ? (data.entityType as EntityType) : undefined;
  const entityId = typeof data?.entityId === 'string' ? data.entityId : undefined;

  const type = typeof data?.type === 'string' ? data.type : undefined;
  const quotationId = typeof data?.quotationId === 'string' ? data.quotationId : entityId;

  if (type === 'QUOTATION_APPROVED' && quotationId) {
    navigateIntoMain('QuotationDetails', { quotationId });
    return;
  }

  // `notifyDirectorsQuotationSubmitted` is the only sender of
  // `QUOTATION_SUBMITTED` against a `Requirement` entity (the self-notify
  // variant on quotation creation targets a `Quotation` entity instead —
  // see `entityType: 'Quotation'` below) — always a Director recipient, so
  // it lands on their own review screen (Compare/Select/Finalize), not the
  // Department User's `RequirementDetails`.
  if (type === 'QUOTATION_SUBMITTED' && entityType === 'Requirement' && entityId) {
    navigateIntoMain('DirectorRequirementReview', { requirementId: entityId });
    return;
  }

  switch (entityType) {
    case 'User':
      navigateIntoMain('Profile');
      return;
    case 'Department':
      if (entityId) {
        navigateIntoMain('DepartmentDetails', { departmentId: entityId });
        return;
      }
      break;
    case 'Requirement':
      if (entityId) {
        navigateIntoMain('RequirementDetails', { requirementId: entityId });
        return;
      }
      navigateIntoMain('Requirements');
      return;
    case 'Quotation':
      if (quotationId) {
        navigateIntoMain('QuotationDetails', { quotationId });
        return;
      }
      navigateIntoMain('Quotations');
      return;
    case 'PurchaseOrder':
      if (entityId) {
        navigateIntoMain('PurchaseOrderDetails', { purchaseOrderId: entityId });
        return;
      }
      navigateIntoMain('PurchaseOrders');
      return;
    case 'Grn':
      if (entityId) {
        navigateIntoMain('GrnDetails', { grnId: entityId });
        return;
      }
      navigateIntoMain('GrnList');
      return;
    case 'Invoice':
      if (entityId) {
        navigateIntoMain('InvoiceDetails', { invoiceId: entityId });
        return;
      }
      navigateIntoMain('InvoiceList');
      return;
    case 'Payment':
      if (entityId) {
        navigateIntoMain('PaymentDetails', { paymentId: entityId });
        return;
      }
      navigateIntoMain('Payments');
      return;
    default:
      break;
  }

  navigateIntoMain('Notifications');
}
