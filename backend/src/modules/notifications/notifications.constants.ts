import { NotificationType } from './notifications.model';

/**
 * Notifications module — constants.
 */

/** FCM's own hard limit on tokens per `sendEachForMulticast` call — `NotificationService` chunks any batch larger than this. */
export const MAX_PUSH_TOKENS_PER_BATCH = 500;

export interface NotificationTemplate {
  title: string;
  /** `{placeholder}` tokens filled in from the `templateData` passed to `NotificationService.notify` — see `renderTemplate` there. */
  body: string;
}

/**
 * One entry per `NotificationType` — the single source of truth for what a
 * notification says, so every call site (`notifyUserCreated`,
 * `notifyRequirementCreated`, ...) shares the same rendering logic instead
 * of re-writing similar title/body strings inline. `{placeholder}` names
 * must match the `templateData` keys each `NotificationService.notify*`
 * wrapper method supplies — see that file for the exact keys per type.
 */
export const NOTIFICATION_TEMPLATES: Record<NotificationType, NotificationTemplate> = {
  [NotificationType.UserCreated]: {
    title: 'Welcome to Vendor Management',
    body: 'Your account has been created. Employee ID: {employeeId}. Sign in with the temporary password you were given to get started.',
  },
  [NotificationType.RequirementCreated]: {
    title: 'New requirement created',
    body: '{requirementTitle} was created and is ready for the next step.',
  },
  [NotificationType.RequirementSubmitted]: {
    title: 'Requirement submitted',
    body: '{requirementTitle} was submitted for approval.',
  },
  [NotificationType.RequirementApprovalPending]: {
    title: 'Requirement awaiting your approval',
    body: '{requirementTitle} is waiting for your review.',
  },
  [NotificationType.RequirementApproved]: {
    title: 'Requirement approved',
    body: '{requirementTitle} was approved by {approverName}.',
  },
  [NotificationType.RequirementReturned]: {
    title: 'Requirement returned',
    body: '{requirementTitle} was returned for changes by {approverName}.',
  },
  [NotificationType.RequirementRejected]: {
    title: 'Requirement rejected',
    body: '{requirementTitle} was rejected by {approverName}.',
  },
  [NotificationType.VendorInvited]: {
    title: 'Vendor invited',
    body: '{vendorName} was invited to submit a quotation.',
  },
  [NotificationType.QuotationSubmitted]: {
    title: 'Quotation submitted',
    body: 'A quotation for {requirementTitle} was submitted for approval.',
  },
  [NotificationType.QuotationReceived]: {
    title: 'Quotation received',
    body: '{vendorName} submitted a quotation for {requirementTitle}.',
  },
  [NotificationType.QuotationApprovalPending]: {
    title: 'Quotation awaiting your approval',
    body: '{approverName} has approved the quotation for {requirementTitle}. Your approval is pending.',
  },
  [NotificationType.DirectorApprovalRequired]: {
    title: 'Director approval required',
    body: '{documentLabel} needs your approval as {directorRole}.',
  },
  [NotificationType.QuotationApproved]: {
    title: 'Quotation Approved',
    body: 'Your quotation has been approved by the Director. Vendor registration is now ready.',
  },
  [NotificationType.QuotationRejected]: {
    title: 'Quotation rejected',
    body: 'The quotation for {requirementTitle} was rejected.',
  },
  [NotificationType.QuotationFinalized]: {
    title: 'Quotation finalized',
    body: 'The quotation from {vendorName} was finalized. Please proceed with next steps.',
  },
  [NotificationType.QuotationParsed]: {
    title: 'Quotation parsed',
    body: 'AI finished extracting the quotation for {requirementTitle} — ready for your review.',
  },
  [NotificationType.QuotationReviewRequired]: {
    title: 'Quotation needs manual review',
    body: 'AI extraction for {requirementTitle} had low confidence on some fields — please verify before saving.',
  },
  [NotificationType.PurchaseOrderCreated]: {
    title: 'New Purchase Order Created',
    body: '{poNumber} · {departmentName} · Vendor: {vendorName} · Created by {createdByName} · Amount: {totalAmount} · {poDate} · Status: SUBMITTED.',
  },
  [NotificationType.PurchaseOrderSent]: {
    title: 'Purchase Order Successfully Sent',
    body: 'Purchase order {poNumber} was sent to {vendorName} via {channel}.',
  },
  [NotificationType.PoIssued]: {
    title: 'Purchase order issued',
    body: 'Purchase order {poNumber} was issued to {vendorName}.',
  },
  [NotificationType.GrnRecorded]: {
    title: 'Goods receipt recorded',
    body: '{grnNumber} was recorded against {poNumber} by {receivedByName} — awaiting your verification.',
  },
  [NotificationType.GrnVerified]: {
    title: 'Goods receipt verified',
    body: '{grnNumber} against {poNumber} was verified.',
  },
  [NotificationType.GrnRejected]: {
    title: 'Goods receipt rejected',
    body: '{grnNumber} against {poNumber} was rejected: {reason}',
  },
  [NotificationType.VendorApproved]: {
    title: 'Vendor approved',
    body: '{vendorName} was approved and is now active.',
  },
  [NotificationType.InvoiceUploaded]: {
    title: 'Invoice uploaded',
    body: '{vendorName} uploaded an invoice for {poNumber}.',
  },
  [NotificationType.InvoiceSubmitted]: {
    title: 'Invoice submitted',
    body: '{invoiceNumber} for {poNumber} was submitted for verification.',
  },
  [NotificationType.InvoiceVerified]: {
    title: 'Invoice verified',
    body: '{invoiceNumber} against {poNumber} was verified.',
  },
  [NotificationType.InvoiceRejected]: {
    title: 'Invoice rejected',
    body: '{invoiceNumber} against {poNumber} was rejected: {reason}',
  },
  [NotificationType.PaymentProcessed]: {
    title: 'Payment processed',
    body: 'A payment of {amount} for {poNumber} is being processed.',
  },
  [NotificationType.PaymentCompleted]: {
    title: 'Payment completed',
    body: 'Payment of {amount} for {poNumber} was completed.',
  },
  [NotificationType.PasswordReset]: {
    title: 'Password reset',
    body: 'Your password was reset. If this wasn’t you, contact your administrator immediately.',
  },
  [NotificationType.PasswordChanged]: {
    title: 'Password changed',
    body: 'Your password was changed successfully.',
  },
  [NotificationType.SystemAnnouncement]: {
    title: '{announcementTitle}',
    body: '{announcementBody}',
  },
  [NotificationType.VendorSubmitted]: {
    title: 'Vendor Registration Submitted',
    body: 'Vendor {vendorName} has submitted their onboarding details.',
  },
  [NotificationType.VendorPendingVerification]: {
    title: 'Vendor Pending Verification',
    body: 'Vendor {vendorName} is waiting for Accounts verification.',
  },
};
