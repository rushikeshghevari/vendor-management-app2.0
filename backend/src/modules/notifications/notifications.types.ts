import type { EntityType } from '@shared/database';
import type { NotificationPriority, NotificationType } from './notifications.model';

/**
 * Notifications module — domain types.
 *
 * Decoupled from both the Mongoose document shape (`INotification`) and
 * the HTTP DTOs (`notifications.dto.ts`) — these are what
 * `NotificationsService`/`DeviceService` actually consume, built by the
 * controller from validated (but still HTTP-shaped) query/body input.
 */
export interface NotificationListFilters {
  page: number;
  limit: number;
  isRead?: boolean | undefined;
  type?: NotificationType | undefined;
  sortOrder: 'asc' | 'desc';
}

/**
 * What every `NotificationService.notify*` wrapper (`notifyUserCreated`,
 * `notifyRequirementCreated`, ...) assembles before handing off to the
 * single generic `notify()` method. `templateData` keys must match the
 * `{placeholder}` tokens in that type's `NOTIFICATION_TEMPLATES` entry.
 */
export interface NotifyInput {
  type: NotificationType;
  userId: string;
  entityType?: EntityType | undefined;
  entityId?: string | undefined;
  priority?: NotificationPriority | undefined;
  templateData?: Record<string, string> | undefined;
  metadata?: Record<string, unknown> | undefined;
}
