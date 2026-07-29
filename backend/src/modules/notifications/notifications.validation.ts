import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { NotificationType } from './notifications.model';
import { DevicePlatform } from './device.model';

/**
 * Notifications module — request validation schemas.
 */

export const registerDeviceSchema = z.object({
  fcmToken: z.string().trim().min(1, 'fcmToken is required'),
  platform: z.enum(DevicePlatform),
  deviceId: z.string().trim().min(1, 'deviceId is required'),
  appVersion: z.string().trim().max(50).nullable().optional(),
});

/** Identifies the row to deactivate by `deviceId` (what the client itself knows about its own install), not by `fcmToken` — mirrors `registerDeviceSchema`'s own `{user, deviceId}` upsert key. */
export const unregisterDeviceSchema = z.object({
  deviceId: z.string().trim().min(1, 'deviceId is required'),
});

export const notificationIdParamSchema = z.object({
  id: objectIdSchema,
});

export const notificationListQuerySchema = paginationQuerySchema.extend({
  isRead: z.coerce.boolean().optional(),
  type: z.enum(NotificationType).optional(),
});

export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;
export type UnregisterDeviceInput = z.infer<typeof unregisterDeviceSchema>;
export type NotificationIdParam = z.infer<typeof notificationIdParamSchema>;
export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;
