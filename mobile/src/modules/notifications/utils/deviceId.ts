import { Platform } from 'react-native';
import * as Application from 'expo-application';
import type { DevicePlatform } from '../types/notifications.types';

/** This device's platform, in the shape `DeviceService.registerDevice` expects on the backend — `null` on web, which has no push registration flow wired up yet. */
export function getDevicePlatform(): DevicePlatform | null {
  if (Platform.OS === 'android') return 'ANDROID';
  if (Platform.OS === 'ios') return 'IOS';
  return null;
}

/**
 * A stable per-install identifier, independent of the FCM token (which can
 * rotate) — what `{user, deviceId}` upserts on server-side (see
 * `backend/src/modules/notifications/device.model.ts`). Android's hardware
 * ID is synchronous; iOS's vendor ID is not, so this stays `async` for both.
 */
export async function getStableDeviceId(): Promise<string | null> {
  if (Platform.OS === 'android') {
    return Application.getAndroidId();
  }
  if (Platform.OS === 'ios') {
    return Application.getIosIdForVendorAsync();
  }
  return null;
}
