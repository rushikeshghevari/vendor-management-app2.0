import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { NotificationsService } from './notifications.service';
import { DeviceService } from './device.service';
import type {
  NotificationIdParam,
  NotificationListQuery,
  RegisterDeviceInput,
  UnregisterDeviceInput,
} from './notifications.validation';

/**
 * Notifications module — HTTP controllers.
 *
 * Translates requests into `NotificationsService`/`DeviceService` calls
 * and responds via `shared/responses`. No business logic lives here — see
 * those two service classes for that. Every route is scoped to `req.user`
 * — there's no admin endpoint to read/manage another user's notifications
 * or devices.
 */
export class NotificationsController {
  private readonly notificationsService = new NotificationsService();
  private readonly deviceService = new DeviceService();

  registerDevice = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const input = req.body as RegisterDeviceInput;
    const device = await this.deviceService.registerDevice(req.user.id, input);
    res.status(201).json(new ApiResponse(201, device, 'Device registered successfully'));
  };

  unregisterDevice = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { deviceId } = req.body as UnregisterDeviceInput;
    await this.deviceService.unregisterDevice(req.user.id, deviceId);
    res.status(200).json(new ApiResponse(200, null, 'Device unregistered successfully'));
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const query = req.query as unknown as NotificationListQuery;
    const result = await this.notificationsService.list(req.user.id, query);
    res.status(200).json(new ApiResponse(200, result));
  };

  markRead = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as NotificationIdParam;
    const notification = await this.notificationsService.markRead(req.user.id, id);
    res.status(200).json(new ApiResponse(200, notification, 'Notification marked as read'));
  };

  markAllRead = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const result = await this.notificationsService.markAllRead(req.user.id);
    res.status(200).json(new ApiResponse(200, result, 'All notifications marked as read'));
  };
}
