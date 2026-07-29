import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as Application from 'expo-application';
import { useAppSelector } from '@store/hooks';
import { navigateToNotificationTarget } from '../utils/navigateToNotificationTarget';
import { getDevicePlatform, getStableDeviceId } from '../utils/deviceId';
import { useRegisterDeviceMutation } from '../services/notifications.api';

// Governs how a push is presented while the app is in the foreground — for
// a background/terminated app this has no effect, the OS shows it in the
// tray regardless (see PUSH_NOTIFICATIONS_SETUP.md's testing checklist).
// Must be registered at module scope, before any component mounts, or an
// early foreground push could arrive with no handler installed yet.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const ANDROID_CHANNEL_ID = 'default';

/**
 * Registers this device for push once signed in, re-registers on FCM token
 * rotation, and deep-links a notification tap to its related screen — both
 * while backgrounded and on a cold start launched by tapping one. Mounted
 * once from `MainStack` (see MainStack.tsx), so it's only ever active for
 * an authenticated session, matching `DeviceService`'s own per-user scoping
 * and the backend's `requireAuth`-only device routes.
 */
export function usePushNotifications(): void {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const [registerDevice] = useRegisterDeviceMutation();
  const deviceIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !Device.isDevice) {
      // Simulators/emulators (and the pre-login screens, via the outer
      // `isAuthenticated` check) have no real push token to register.
      return;
    }

    const platform = getDevicePlatform();
    if (!platform) {
      return;
    }

    let isCancelled = false;

    void (async () => {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      const finalStatus =
        existingStatus === 'granted'
          ? existingStatus
          : (await Notifications.requestPermissionsAsync()).status;
      if (finalStatus !== 'granted' || isCancelled) {
        return;
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
          name: 'Default',
          importance: Notifications.AndroidImportance.HIGH,
        });
      }

      const deviceId = await getStableDeviceId();
      if (!deviceId || isCancelled) {
        return;
      }
      deviceIdRef.current = deviceId;

      const token = await Notifications.getDevicePushTokenAsync();
      if (isCancelled) {
        return;
      }

      try {
        await registerDevice({
          fcmToken: token.data as string,
          platform,
          deviceId,
          appVersion: Application.nativeApplicationVersion,
        }).unwrap();
      } catch {
        // Best-effort — a failed registration must not block app usage;
        // the next login/foreground retries it.
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, [isAuthenticated, registerDevice]);

  useEffect(() => {
    // FCM can roll the token while the app is running (rare, but the SDK
    // documents it) — re-register immediately so the backend never keeps
    // sending to a now-stale one.
    if (!isAuthenticated) {
      return undefined;
    }
    const platform = getDevicePlatform();
    if (!platform) {
      return undefined;
    }

    const subscription = Notifications.addPushTokenListener((token) => {
      const deviceId = deviceIdRef.current;
      if (!deviceId) {
        return;
      }
      void registerDevice({
        fcmToken: token.data as string,
        platform,
        deviceId,
        appVersion: Application.nativeApplicationVersion,
      });
    });
    return () => subscription.remove();
  }, [isAuthenticated, registerDevice]);

  useEffect(() => {
    const responseSubscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        navigateToNotificationTarget(response.notification.request.content.data);
      },
    );

    // A tap that *launched* the app (it was terminated, not backgrounded)
    // fires no event on the listener above — it has to be read once on
    // mount instead.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        navigateToNotificationTarget(response.notification.request.content.data);
      }
    });

    return () => responseSubscription.remove();
  }, []);
}
