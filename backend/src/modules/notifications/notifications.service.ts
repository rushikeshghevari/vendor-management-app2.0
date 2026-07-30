import type { HydratedDocument, QueryFilter } from 'mongoose';
import { User } from '@modules/users';
import { Role as RoleModel } from '@modules/auth';
import { EntityType, RecordStatus } from '@shared/database';
import { Role as RoleConstant } from '@shared/constants';
import { buildPaginationMeta, getSkip } from '@shared/helpers';
import { ApiError } from '@shared/responses';
import { firebaseService } from '@shared/firebase';
import { emailProvider } from '@shared/email';
import { whatsappProvider } from '@shared/whatsapp';
import { smsProvider } from '@shared/sms';
import { logger } from '@shared/logger';
import { MAX_PUSH_TOKENS_PER_BATCH, NOTIFICATION_TEMPLATES } from './notifications.constants';
import type {
  MarkAllReadResponseDto,
  NotificationListResponseDto,
  NotificationResponseDto,
} from './notifications.dto';
import {
  Notification,
  NotificationChannel,
  NotificationPriority,
  NotificationType,
  type INotification,
} from './notifications.model';
import { NotificationQueue, NotificationQueueStatus } from './notification-queue.model';
import type { NotificationListFilters, NotifyInput } from './notifications.types';
import { DeviceService } from './device.service';

/** Fills `{placeholder}` tokens in a template string from `data`; an unmatched placeholder is left as-is rather than silently blanked, so a missing key is obvious in the delivered text instead of invisible. */
function renderTemplate(template: string, data: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => data[key] ?? match);
}

function toResponseDto(doc: INotification): NotificationResponseDto {
  return {
    id: doc._id.toString(),
    title: doc.title,
    body: doc.message,
    type: doc.type,
    entityType: doc.entityType,
    entityId: doc.entityId ? doc.entityId.toString() : null,
    user: doc.recipient.toString(),
    priority: doc.priority,
    metadata: doc.metadata ?? null,
    isRead: doc.isRead,
    createdAt: doc.createdAt,
    sentAt: doc.sentAt,
  };
}

/**
 * Notifications module — business logic.
 *
 * The only module allowed to call `FirebaseService` (see
 * `shared/firebase/firebase.service.ts`'s own doc comment) — every
 * feature module reaches push/email/WhatsApp/SMS delivery exclusively
 * through the `notify*` methods here, never a provider directly. Mirrors
 * `DepartmentsService`/`UsersService`'s framework-agnostic shape: no
 * `req`/`res`, only called from `notifications.controller.ts` (plus the
 * `notify*` hooks, called from other modules' own services).
 */
export class NotificationsService {
  private readonly deviceService = new DeviceService();

  async list(userId: string, filters: NotificationListFilters): Promise<NotificationListResponseDto> {
    const filter: QueryFilter<INotification> = { recipient: userId, isDeleted: false };
    if (filters.isRead !== undefined) {
      filter.isRead = filters.isRead;
    }
    if (filters.type) {
      filter.type = filters.type;
    }

    const skip = getSkip(filters.page, filters.limit);
    const sortDirection = filters.sortOrder === 'asc' ? 1 : -1;

    const [docs, totalItems, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ isRead: 1, createdAt: sortDirection })
        .skip(skip)
        .limit(filters.limit)
        .exec(),
      Notification.countDocuments(filter).exec(),
      Notification.countDocuments({ recipient: userId, isDeleted: false, isRead: false }).exec(),
    ]);

    return {
      items: docs.map(toResponseDto),
      meta: buildPaginationMeta(filters.page, filters.limit, totalItems),
      unreadCount,
    };
  }

  async markRead(userId: string, id: string): Promise<NotificationResponseDto> {
    const doc = await Notification.findOne({ _id: id, recipient: userId, isDeleted: false }).exec();
    if (!doc) {
      throw ApiError.notFound('Notification not found');
    }

    if (!doc.isRead) {
      doc.isRead = true;
      doc.readAt = new Date();
      await doc.save();
    }

    return toResponseDto(doc);
  }

  async markAllRead(userId: string): Promise<MarkAllReadResponseDto> {
    const result = await Notification.updateMany(
      { recipient: userId, isDeleted: false, isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
    ).exec();

    return { modifiedCount: result.modifiedCount };
  }

  /**
   * Central send path: renders the template, saves the in-app record
   * (so it exists even if every delivery channel fails or isn't
   * configured), then attempts delivery on each of `doc.channels` —
   * `InApp`/`Push` today, `Email`/`Whatsapp`/`Sms` reserved for when
   * those providers are wired (see `deliverToChannel`). Never throws: a
   * delivery failure is recorded on `NotificationQueue`, not surfaced to
   * the caller, since e.g. `UsersService.create` succeeding must not
   * hinge on whether a push happened to go out.
   */
  async notify(input: NotifyInput): Promise<NotificationResponseDto> {
    const template = NOTIFICATION_TEMPLATES[input.type];
    const data = input.templateData ?? {};
    const title = renderTemplate(template.title, data);
    const body = renderTemplate(template.body, data);

    const doc = await Notification.create({
      recipient: input.userId,
      type: input.type,
      title,
      message: body,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      priority: input.priority ?? NotificationPriority.Normal,
      metadata: input.metadata ?? {},
      channels: [NotificationChannel.InApp, NotificationChannel.Push],
    });

    await this.deliver(doc, title, body);

    return toResponseDto(doc);
  }

  private async deliver(
    doc: HydratedDocument<INotification>,
    title: string,
    body: string,
  ): Promise<void> {
    for (const channel of doc.channels) {
      // `InApp` has nothing further to deliver — the `Notification` record
      // itself *is* the in-app delivery, already persisted above.
      if (channel === NotificationChannel.InApp) {
        continue;
      }

      const queueEntry = await NotificationQueue.create({
        notification: doc._id,
        recipientUser: doc.recipient,
        channel,
        payload: { title, body },
        status: NotificationQueueStatus.Processing,
        attempts: 1,
        lastAttemptAt: new Date(),
      });

      try {
        const result = await this.deliverToChannel(channel, doc, title, body);
        queueEntry.status = result.cancelled
          ? NotificationQueueStatus.Cancelled
          : NotificationQueueStatus.Sent;
        queueEntry.sentAt = result.cancelled ? null : new Date();
        queueEntry.providerResponse = result.response;
        queueEntry.failureReason = result.cancelled ? (result.reason ?? null) : null;
        await queueEntry.save();
      } catch (error) {
        queueEntry.status = NotificationQueueStatus.Failed;
        queueEntry.failureReason = error instanceof Error ? error.message : 'Unknown error';
        await queueEntry.save();
        logger.error(`Notification delivery failed on channel ${channel}`, {
          notificationId: doc._id.toString(),
          error,
        });
      }
    }

    doc.sentAt = new Date();
    await doc.save();
  }

  private async deliverToChannel(
    channel: NotificationChannel,
    doc: HydratedDocument<INotification>,
    title: string,
    body: string,
  ): Promise<{ cancelled: boolean; reason?: string; response: Record<string, unknown> | null }> {
    switch (channel) {
      case NotificationChannel.Push:
        return this.deliverPush(doc, title, body);
      case NotificationChannel.Email:
        return this.deliverEmail(doc, title, body);
      case NotificationChannel.Whatsapp:
        return this.deliverWhatsApp(doc, body);
      case NotificationChannel.Sms:
        return this.deliverSms(doc, body);
      case NotificationChannel.InApp:
        return { cancelled: false, response: null };
    }
  }

  private async deliverPush(
    doc: HydratedDocument<INotification>,
    title: string,
    body: string,
  ): Promise<{ cancelled: boolean; reason?: string; response: Record<string, unknown> | null }> {
    const tokens = await this.deviceService.getActiveTokensForUser(doc.recipient.toString());
    if (tokens.length === 0) {
      return { cancelled: true, reason: 'No active devices registered', response: null };
    }
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase is not configured (FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY)');
    }

    const pushData: Record<string, string> = {
      notificationId: doc._id.toString(),
      type: doc.type,
      ...(doc.entityType ? { entityType: doc.entityType } : {}),
      ...(doc.entityId ? { entityId: doc.entityId.toString() } : {}),
    };

    let successCount = 0;
    let failureCount = 0;
    const invalidTokens: string[] = [];
    for (let i = 0; i < tokens.length; i += MAX_PUSH_TOKENS_PER_BATCH) {
      const chunk = tokens.slice(i, i + MAX_PUSH_TOKENS_PER_BATCH);
      const result = await firebaseService.sendToTokens(chunk, { title, body, data: pushData });
      successCount += result.successCount;
      failureCount += result.failureCount;
      invalidTokens.push(...result.invalidTokens);
    }

    if (invalidTokens.length > 0) {
      await this.deviceService.deactivateTokens(invalidTokens);
    }

    if (successCount === 0) {
      throw new Error(`Push delivery failed for all ${tokens.length} device(s)`);
    }

    return { cancelled: false, response: { successCount, failureCount, deactivatedTokens: invalidTokens.length } };
  }

  private async deliverEmail(
    doc: HydratedDocument<INotification>,
    title: string,
    body: string,
  ): Promise<{ cancelled: boolean; reason?: string; response: Record<string, unknown> | null }> {
    if (!emailProvider) {
      return { cancelled: true, reason: 'Email provider not configured', response: null };
    }
    const recipient = await User.findById(doc.recipient).select('email').lean().exec();
    if (!recipient) {
      throw new Error('Recipient user no longer exists');
    }
    await emailProvider.send({ to: recipient.email, subject: title, html: `<p>${body}</p>` });
    return { cancelled: false, response: { to: recipient.email } };
  }

  private async deliverWhatsApp(
    doc: HydratedDocument<INotification>,
    body: string,
  ): Promise<{ cancelled: boolean; reason?: string; response: Record<string, unknown> | null }> {
    if (!whatsappProvider) {
      return { cancelled: true, reason: 'WhatsApp provider not configured', response: null };
    }
    const recipient = await User.findById(doc.recipient).select('phone').lean().exec();
    if (!recipient?.phone) {
      return { cancelled: true, reason: 'Recipient has no phone number on file', response: null };
    }
    await whatsappProvider.send({ to: recipient.phone, templateName: doc.type, variables: { body } });
    return { cancelled: false, response: { to: recipient.phone } };
  }

  private async deliverSms(
    doc: HydratedDocument<INotification>,
    body: string,
  ): Promise<{ cancelled: boolean; reason?: string; response: Record<string, unknown> | null }> {
    if (!smsProvider) {
      return { cancelled: true, reason: 'SMS provider not configured', response: null };
    }
    const recipient = await User.findById(doc.recipient).select('phone').lean().exec();
    if (!recipient?.phone) {
      return { cancelled: true, reason: 'Recipient has no phone number on file', response: null };
    }
    await smsProvider.send({ to: recipient.phone, body });
    return { cancelled: false, response: { to: recipient.phone } };
  }

  // ---- Workflow-event hooks -------------------------------------------
  //
  // Thin, semantically-named wrappers around `notify()` — this is the
  // "hook ready to call from business logic" surface the feature spec
  // asks for. Wired into real call sites today: `notifyUserCreated`/
  // `notifyPasswordChanged`/`notifyPasswordReset` (`users.service.ts`'s
  // `create()`, `auth.service.ts`'s `changePassword()`/`resetPassword()`);
  // `notifyRequirementCreated`/`notifyRequirementSubmitted`/
  // `notifyRequirementApprovalPending`/`notifyRequirementApproved`/
  // `notifyRequirementReturned` (`requirements.service.ts`'s `create()`/
  // `submit()`/`approve()`/`reject()`); `notifyQuotationSubmitted`/
  // `notifyQuotationApproved`/`notifyQuotationRejected`
  // (`quotations.service.ts`'s `createQuotationAndItems()`/`approve()`/
  // `reject()` — the latter two notify the requirement's own
  // `requestedBy`, not the director who just acted, since they already
  // know); and `notifyVendorApproved` (`vendors.service.ts`'s
  // `updateStatus()`, when a vendor is approved that was onboarded
  // through the public portal — silently a no-op for vendors created
  // directly, which have no invite to notify). The rest have no owning
  // business logic to call them from yet: `purchase-orders`/`invoices`/
  // `payments` remain model-only modules. Implemented and exported either
  // way, ready to be called the moment those modules catch up.

  async notifyUserCreated(
    userId: string,
    employeeId: string | null,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.UserCreated,
      userId,
      entityType: EntityType.User,
      entityId: userId,
      templateData: { employeeId: employeeId ?? '—' },
    });
  }

  async notifyPasswordChanged(userId: string): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.PasswordChanged,
      userId,
      entityType: EntityType.User,
      entityId: userId,
    });
  }

  async notifyPasswordReset(userId: string): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.PasswordReset,
      userId,
      entityType: EntityType.User,
      entityId: userId,
    });
  }

  async notifyRequirementCreated(
    userId: string,
    requirementId: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.RequirementCreated,
      userId,
      entityType: EntityType.Requirement,
      entityId: requirementId,
      templateData: { requirementTitle },
    });
  }

  /** Confirms to the requester that their own submission went through — distinct from `notifyRequirementApprovalPending`, sent to the HOD who now owes a decision. */
  async notifyRequirementSubmitted(
    userId: string,
    requirementId: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.RequirementSubmitted,
      userId,
      entityType: EntityType.Requirement,
      entityId: requirementId,
      templateData: { requirementTitle },
    });
  }

  async notifyRequirementApprovalPending(
    userId: string,
    requirementId: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.RequirementApprovalPending,
      userId,
      entityType: EntityType.Requirement,
      entityId: requirementId,
      templateData: { requirementTitle },
    });
  }

  async notifyRequirementApproved(
    userId: string,
    requirementId: string,
    requirementTitle: string,
    approverName: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.RequirementApproved,
      userId,
      entityType: EntityType.Requirement,
      entityId: requirementId,
      templateData: { requirementTitle, approverName },
    });
  }

  async notifyRequirementReturned(
    userId: string,
    requirementId: string,
    requirementTitle: string,
    approverName: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.RequirementReturned,
      userId,
      entityType: EntityType.Requirement,
      entityId: requirementId,
      templateData: { requirementTitle, approverName },
    });
  }

  async notifyRequirementRejected(
    userId: string,
    requirementId: string,
    requirementTitle: string,
    approverName: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.RequirementRejected,
      userId,
      entityType: EntityType.Requirement,
      entityId: requirementId,
      templateData: { requirementTitle, approverName },
    });
  }

  async notifyQuotationSubmitted(
    userId: string,
    quotationId: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.QuotationSubmitted,
      userId,
      entityType: EntityType.Quotation,
      entityId: quotationId,
      templateData: { requirementTitle },
    });
  }

  /** Fired the moment a vendor's quotation document is uploaded (before AI extraction, before a `Quotation` even exists) — `entityType: QuotationAttachment` since that's the only record that exists yet. */
  async notifyQuotationReceived(
    userId: string,
    attachmentId: string,
    vendorName: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.QuotationReceived,
      userId,
      entityType: EntityType.QuotationAttachment,
      entityId: attachmentId,
      templateData: { vendorName, requirementTitle },
    });
  }

  /** AI extraction finished with high enough confidence that nothing needs to change before review — as opposed to `notifyManualReviewRequired`, fired instead when it didn't. */
  async notifyQuotationParsed(
    userId: string,
    attachmentId: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.QuotationParsed,
      userId,
      entityType: EntityType.QuotationAttachment,
      entityId: attachmentId,
      templateData: { requirementTitle },
    });
  }

  async notifyManualReviewRequired(
    userId: string,
    attachmentId: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.QuotationReviewRequired,
      userId,
      entityType: EntityType.QuotationAttachment,
      entityId: attachmentId,
      templateData: { requirementTitle },
    });
  }

  async notifyQuotationApproved(
    userId: string,
    quotationId: string,
    requirementTitle: string,
    quotationNumber?: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.QuotationApproved,
      userId,
      entityType: EntityType.Quotation,
      entityId: quotationId,
      priority: NotificationPriority.High,
      templateData: { requirementTitle, quotationNumber: quotationNumber ?? '' },
      metadata: { requirementName: requirementTitle, quotationNumber: quotationNumber ?? null },
    });
  }

  /**
   * "Director 1 has approved. Your approval is pending." — fired by
   * `QuotationsService.finalize()` at every director's approval that
   * *doesn't* fully satisfy the quotation's required approvers yet, to
   * each director still owed a decision. Was `notifyDirectorsPendingApproval`
   * (unused, singular target despite the plural name) — renamed since it's
   * now the real call site, and `approverName` lets the message actually
   * name who already approved rather than a generic "awaiting approval".
   */
  async notifyDirectorApprovalPending(
    userId: string,
    quotationId: string,
    requirementTitle: string,
    approverName: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.QuotationApprovalPending,
      userId,
      entityType: EntityType.Quotation,
      entityId: quotationId,
      priority: NotificationPriority.High,
      templateData: { requirementTitle, approverName },
    });
  }

  async notifyAccountsAndPaymentsOfFinalizedQuotation(
    quotationId: string,
    companyName: string,
  ): Promise<void> {
    const roles = await RoleModel.find({ code: { $in: [RoleConstant.AccountsDepartment, RoleConstant.PaymentDepartment] } }).exec();
    if (roles.length === 0) return;
    
    const roleIds = roles.map(r => r._id);
    const users = await User.find({ role: { $in: roleIds }, isDeleted: false, status: RecordStatus.Active }).exec();
    
    for (const user of users) {
      try {
        await this.notify({
          type: NotificationType.QuotationFinalized,
          userId: user._id.toString(),
          entityType: EntityType.Quotation,
          entityId: quotationId,
          templateData: { vendorName: companyName },
        });
      } catch (error) {
        logger.error('Failed to notify accounts/payments user of finalized quotation', { userId: user._id.toString(), quotationId, error });
      }
    }
  }

  async notifyQuotationRejected(
    userId: string,
    quotationId: string,
    requirementTitle: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.QuotationRejected,
      userId,
      entityType: EntityType.Quotation,
      entityId: quotationId,
      templateData: { requirementTitle },
    });
  }

  /** `entityType`/`entityId` are the document actually awaiting approval (a `Quotation`, a future PO, ...) — director approval isn't specific to one entity type, unlike the other hooks here. */
  async notifyDirectorApprovalRequired(
    userId: string,
    entityType: EntityType,
    entityId: string,
    documentLabel: string,
    directorRole: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.DirectorApprovalRequired,
      userId,
      entityType,
      entityId,
      templateData: { documentLabel, directorRole },
    });
  }

  async notifyPurchaseOrderCreated(
    userId: string,
    purchaseOrderId: string,
    data: {
      poNumber: string;
      departmentName: string;
      vendorName: string;
      createdByName: string;
      totalAmount: string;
      poDate: string;
    },
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.PurchaseOrderCreated,
      userId,
      entityType: EntityType.PurchaseOrder,
      entityId: purchaseOrderId,
      priority: NotificationPriority.High,
      templateData: { ...data },
    });
  }

  async notifyPurchaseOrderSentToVendor(
    userId: string,
    purchaseOrderId: string,
    poNumber: string,
    vendorName: string,
    channel: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.PurchaseOrderSent,
      userId,
      entityType: EntityType.PurchaseOrder,
      entityId: purchaseOrderId,
      templateData: { poNumber, vendorName, channel },
    });
  }

  /** Fired when a Department User records a GRN — targets Accounts, who owe the verify/reject decision. `entityType: Grn` (not `PurchaseOrder`) since the GRN itself is what needs opening/acting on. */
  async notifyGrnRecorded(
    userId: string,
    grnId: string,
    grnNumber: string,
    poNumber: string,
    receivedByName: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.GrnRecorded,
      userId,
      entityType: EntityType.Grn,
      entityId: grnId,
      priority: NotificationPriority.High,
      templateData: { grnNumber, poNumber, receivedByName },
    });
  }

  async notifyGrnVerified(userId: string, grnId: string, grnNumber: string, poNumber: string): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.GrnVerified,
      userId,
      entityType: EntityType.Grn,
      entityId: grnId,
      templateData: { grnNumber, poNumber },
    });
  }

  async notifyGrnRejected(
    userId: string,
    grnId: string,
    grnNumber: string,
    poNumber: string,
    reason: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.GrnRejected,
      userId,
      entityType: EntityType.Grn,
      entityId: grnId,
      priority: NotificationPriority.High,
      templateData: { grnNumber, poNumber, reason },
    });
  }

  /**
   * Sends a plain email to an address outside this system (a vendor — not
   * a `User`, so there's no recipient to attach an in-app `Notification`
   * record to). The only sanctioned way a feature module reaches
   * `emailProvider` directly — see this class's own doc comment
   * ("every feature module reaches push/email/WhatsApp/SMS delivery
   * exclusively through the notify* methods here, never a provider
   * directly"); this is that method for the one case where the recipient
   * genuinely isn't a `User`.
   */
  async sendExternalEmail(
    to: string,
    subject: string,
    html: string,
    attachments?: { filename: string; path: string }[],
  ): Promise<{ sent: boolean; reason?: string }> {
    if (!emailProvider) {
      logger.warn('Email provider not configured — skipping external email', { to, subject });
      return { sent: false, reason: 'Email provider not configured' };
    }
    await emailProvider.send({ to, subject, html, ...(attachments ? { attachments } : {}) });
    return { sent: true };
  }

  async notifyVendorApproved(
    userId: string,
    vendorId: string,
    vendorName: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.VendorApproved,
      userId,
      entityType: EntityType.Vendor,
      entityId: vendorId,
      templateData: { vendorName },
    });
  }

  /** Fired when a Department User submits a DRAFT invoice — targets Accounts, who owe the verify/reject decision. */
  async notifyInvoiceSubmitted(
    userId: string,
    invoiceId: string,
    invoiceNumber: string,
    poNumber: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.InvoiceSubmitted,
      userId,
      entityType: EntityType.Invoice,
      entityId: invoiceId,
      priority: NotificationPriority.High,
      templateData: { invoiceNumber, poNumber },
    });
  }

  async notifyInvoiceVerified(
    userId: string,
    invoiceId: string,
    invoiceNumber: string,
    poNumber: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.InvoiceVerified,
      userId,
      entityType: EntityType.Invoice,
      entityId: invoiceId,
      templateData: { invoiceNumber, poNumber },
    });
  }

  async notifyInvoiceRejected(
    userId: string,
    invoiceId: string,
    invoiceNumber: string,
    poNumber: string,
    reason: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.InvoiceRejected,
      userId,
      entityType: EntityType.Invoice,
      entityId: invoiceId,
      priority: NotificationPriority.High,
      templateData: { invoiceNumber, poNumber, reason },
    });
  }

  async notifyInvoiceUploaded(
    userId: string,
    invoiceId: string,
    poNumber: string,
    vendorName: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.InvoiceUploaded,
      userId,
      entityType: EntityType.Invoice,
      entityId: invoiceId,
      templateData: { poNumber, vendorName },
    });
  }

  async notifyPaymentCompleted(
    userId: string,
    paymentId: string,
    poNumber: string,
    amount: string,
  ): Promise<NotificationResponseDto> {
    return this.notify({
      type: NotificationType.PaymentCompleted,
      userId,
      entityType: EntityType.Payment,
      entityId: paymentId,
      templateData: { poNumber, amount },
    });
  }

  /**
   * `approvalMatrixSnapshot.director1`/`director2` (the "real" per-quotation
   * routing) is deliberately left unpopulated — see `QuotationsService`'s
   * own class doc comment — so notifying from it silently notified nobody,
   * every time. Mirrors `notifyAccountsAndPaymentsOfFinalizedQuotation`:
   * every active Director1/Director2/CEO (the same roles already granted
   * `quotations:approve`) gets notified directly by role instead.
   */
  async notifyDirectorsQuotationSubmitted(
    requirementId: string,
    requirementTitle: string,
  ): Promise<void> {
    const roles = await RoleModel.find({
      code: { $in: [RoleConstant.Director1, RoleConstant.Director2, RoleConstant.Ceo] },
    }).exec();
    if (roles.length === 0) return;

    const roleIds = roles.map((r) => r._id);
    const users = await User.find({ role: { $in: roleIds }, isDeleted: false, status: RecordStatus.Active }).exec();

    for (const user of users) {
      try {
        await this.notify({
          type: NotificationType.QuotationSubmitted,
          userId: user._id.toString(),
          entityType: EntityType.Requirement,
          entityId: requirementId,
          priority: NotificationPriority.High,
          templateData: { requirementTitle },
        });
      } catch (error) {
        logger.error('Failed to notify director of quotation submission', {
          userId: user._id.toString(),
          requirementId,
          error,
        });
      }
    }
  }
}
