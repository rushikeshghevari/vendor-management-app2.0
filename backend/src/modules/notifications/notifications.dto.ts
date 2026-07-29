import type { EntityType } from '@shared/database';
import type { PaginationMeta } from '@shared/helpers';
import type { NotificationType } from './notifications.model';
import type { DevicePlatform } from './device.model';

/**
 * Notifications module — Data Transfer Objects.
 *
 * Request payload shapes are the validation schemas' inferred types (see
 * `notifications.validation.ts`) — these cover the response side, kept
 * independent of the Mongoose document shape. Field names here match the
 * feature spec exactly (`user`, `body`) even though the underlying
 * `INotification` document uses richer internal names (`recipient`,
 * `message`) — see `notifications.service.ts`'s `toResponseDto`, the one
 * place that translates between the two.
 */

export interface NotificationResponseDto {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  entityType: EntityType | null;
  entityId: string | null;
  user: string;
  priority?: string;
  metadata?: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: Date;
  sentAt: Date | null;
}

export interface NotificationListResponseDto {
  items: NotificationResponseDto[];
  meta: PaginationMeta;
  /** Total unread count across the *whole* list (not just this page) — lets `NotificationBell` read a badge number from a cheap `limit: 1` call instead of needing a dedicated endpoint. */
  unreadCount: number;
}

export interface MarkAllReadResponseDto {
  modifiedCount: number;
}

export interface DeviceResponseDto {
  id: string;
  platform: DevicePlatform;
  deviceId: string;
  appVersion: string | null;
  lastActive: Date;
  isActive: boolean;
}
