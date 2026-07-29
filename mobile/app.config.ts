import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * Dynamic Expo config (TypeScript). Values that differ per environment
 * should be read from `process.env` here rather than hardcoded, keeping
 * `EXPO_PUBLIC_*` as the single source of truth (see .env.example).
 */

// `google-services.json` (from Firebase Console -> Project Settings ->
// your Android app) isn't committed — see mobile/PUSH_NOTIFICATIONS_SETUP.md
// for how to get your own. Guarded with `existsSync` so `expo config`/local
// dev keeps working without it. `android.package` below must exactly match
// the package name this file was registered under in the Firebase console
// (mismatched, it silently breaks Google Play services registration).
// expo-notifications' own `getDevicePushTokenAsync()` is what returns the
// raw FCM registration token on Android — this is what
// backend/src/shared/firebase sends to directly, not Expo's own push service.
const googleServicesFile = path.join(__dirname, 'google-services.json');
const hasGoogleServicesFile = fs.existsSync(googleServicesFile);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Vendor Management',
  slug: 'vendor-management',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './src/assets/images/icon.png',
  scheme: 'vendormanagement',
  userInterfaceStyle: 'automatic',
  // New Architecture is on by default from SDK 52+ — no explicit flag needed.
  assetBundlePatterns: ['**/*'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.vendormanagement.app',
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './src/assets/images/adaptive-icon.png',
      backgroundColor: '#ffffff',
    },
    package: 'com.rushikesh.vendormanagement',
    ...(hasGoogleServicesFile ? { googleServicesFile: './google-services.json' } : {}),
  },
  web: {
    favicon: './src/assets/images/favicon.png',
    bundler: 'metro',
  },
  plugins: [
    'expo-secure-store',
    [
      'expo-splash-screen',
      {
        image: './src/assets/images/splash.png',
        resizeMode: 'contain',
        backgroundColor: '#f8fafc',
      },
    ],
    // Default icon/color (falls back to the app icon, tinted by the OS)
    // — no dedicated small monochrome notification icon asset exists yet.
    'expo-notifications',
    '@react-native-community/datetimepicker',
  ],
  experiments: {
    typedRoutes: false,
  },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1',
  },
});
