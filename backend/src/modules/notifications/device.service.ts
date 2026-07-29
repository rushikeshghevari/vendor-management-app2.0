import { ApiError } from '@shared/responses';
import type { DeviceResponseDto } from './notifications.dto';
import { UserDevice, type IUserDevice } from './device.model';
import type { RegisterDeviceInput } from './notifications.validation';

function toDeviceResponseDto(doc: IUserDevice): DeviceResponseDto {
  return {
    id: doc._id.toString(),
    platform: doc.platform,
    deviceId: doc.deviceId,
    appVersion: doc.appVersion,
    lastActive: doc.lastActive,
    isActive: doc.isActive,
  };
}

/**
 * Device-registration module of the notifications system — owns
 * `UserDevice` exclusively. `NotificationService` is the only other module
 * code allowed to read from it (via `getActiveTokensForUser`/
 * `deactivateTokens`), and never writes to it directly.
 */
export class DeviceService {
  /**
   * Upserts on `{user, deviceId}` — the same physical install re-registering
   * (app reopen, FCM token refresh) updates this one row instead of
   * accumulating duplicates, while a genuinely different device for the
   * same user gets its own row (multiple devices per user, by design).
   */
  async registerDevice(userId: string, input: RegisterDeviceInput): Promise<DeviceResponseDto> {
    const doc = await UserDevice.findOneAndUpdate(
      { user: userId, deviceId: input.deviceId },
      {
        $set: {
          fcmToken: input.fcmToken,
          platform: input.platform,
          appVersion: input.appVersion ?? null,
          lastActive: new Date(),
          isActive: true,
          updatedBy: userId,
        },
        $setOnInsert: { createdBy: userId },
      },
      { new: true, upsert: true },
    ).exec();

    // A reinstall can generate a fresh `deviceId` while FCM hands back the
    // same (or a resurrected) token — without this, that old row would
    // stay `isActive: true` and receive duplicate pushes for the same
    // physical device.
    await UserDevice.updateMany(
      { fcmToken: input.fcmToken, _id: { $ne: doc._id } },
      { $set: { isActive: false } },
    ).exec();

    return toDeviceResponseDto(doc);
  }

  async unregisterDevice(userId: string, deviceId: string): Promise<void> {
    const result = await UserDevice.updateOne(
      { user: userId, deviceId },
      { $set: { isActive: false } },
    ).exec();

    if (result.matchedCount === 0) {
      throw ApiError.notFound('Device not found');
    }
  }

  /** Every currently-active FCM token for a user, across all their devices — what `NotificationService` sends a push to. */
  async getActiveTokensForUser(userId: string): Promise<string[]> {
    const devices = await UserDevice.find({ user: userId, isActive: true })
      .select('fcmToken')
      .lean()
      .exec();
    return devices.map((device) => device.fcmToken);
  }

  /** Called by `NotificationService` after `FirebaseService.sendToTokens` reports tokens FCM will never accept again. */
  async deactivateTokens(tokens: string[]): Promise<void> {
    if (tokens.length === 0) {
      return;
    }
    await UserDevice.updateMany({ fcmToken: { $in: tokens } }, { $set: { isActive: false } }).exec();
  }
}
