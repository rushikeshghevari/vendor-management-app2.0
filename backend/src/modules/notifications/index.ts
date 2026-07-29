export { default as notificationsRouter } from './notifications.routes';
export { NotificationsController } from './notifications.controller';
export { NotificationsService } from './notifications.service';
export { DeviceService } from './device.service';

export {
  Notification,
  NotificationType,
  NotificationChannel,
  NotificationPriority,
} from './notifications.model';
export type { INotification } from './notifications.model';
export { NotificationQueue, NotificationQueueStatus } from './notification-queue.model';
export type { INotificationQueue } from './notification-queue.model';
export { UserDevice, DevicePlatform } from './device.model';
export type { IUserDevice } from './device.model';
