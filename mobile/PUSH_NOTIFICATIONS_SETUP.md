# Push Notifications Setup (Firebase Cloud Messaging)

This app ships with a complete FCM notification pipeline (backend `FirebaseService`/`NotificationsService`/`DeviceService` + mobile `expo-notifications` registration/deep-linking). Both `google-services.json` (mobile) and the three `FIREBASE_*` backend env vars are optional — everything else works without them; push notifications are just skipped (and logged) until they're supplied.

> **Status in this repo:** already configured, against Firebase project `vendor-management-4a3fd`. `backend/.env` has real `FIREBASE_*` values (verified: `firebaseService.isConfigured` is `true`), and `mobile/google-services.json` is in place for Android package `com.rushikesh.vendormanagement` (see `mobile/app.config.ts`'s `android.package` — it must exactly match whatever package the Firebase Android app is registered under, or Google Play services silently fails to register). Steps 1–2 below are for reference / setting up a *different* Firebase project; skip to [§3](#3-a-development-build-is-required--expo-go-will-not-work) to actually build and test.

## How it actually sends a push

- The mobile app calls `Notifications.getDevicePushTokenAsync()` (from `expo-notifications`), which returns the **raw FCM registration token** on Android — not an "Expo push token." That's the string registered with the backend via `POST /notifications/register-device`.
- The backend's `FirebaseService` (`backend/src/shared/firebase/firebase.service.ts`) sends directly to those tokens via `firebase-admin`'s `sendEachForMulticast`, bypassing Expo's own push service entirely.
- This means the mobile app and backend must point at the **same Firebase project** — the `google-services.json` below and the backend's `FIREBASE_PROJECT_ID` need to come from that one project.

## 1. Create a Firebase project

1. [Firebase Console](https://console.firebase.google.com/) → **Add project** (Google Analytics is optional, not used here).
2. Inside the project, **Add app → Android**.
   - Package name: whatever `mobile/app.config.ts`'s `android.package` is set to (they must match exactly).
3. Download the generated **`google-services.json`** and place it at `mobile/google-services.json` (already git-ignored — see `.gitignore`). `mobile/app.config.ts` only wires it into the Android build if the file exists, so builds without it keep working, just without real push support.

## 2. Backend credentials (service account)

1. In the Firebase Console: **Project Settings → Service Accounts → Generate new private key**. This downloads a JSON file.
2. Copy three fields from it into `backend/.env` (see `backend/.env.example`):

   | `.env` variable | JSON field |
   |---|---|
   | `FIREBASE_PROJECT_ID` | `project_id` |
   | `FIREBASE_CLIENT_EMAIL` | `client_email` |
   | `FIREBASE_PRIVATE_KEY` | `private_key` — keep it on **one line**, with the literal `\n` sequences exactly as they appear in the JSON; `FirebaseService`'s constructor un-escapes them at startup. |

3. Restart the backend. With all three set, `FirebaseService.isConfigured` becomes `true` and pushes actually send instead of being logged as skipped.

## 3. A development build is required — Expo Go will not work

`expo-notifications`' device-token APIs (and the native Firebase Android SDK the `google-services.json`/plugin wire in) need native code that **Expo Go does not include**. You must build a [development build](https://docs.expo.dev/develop/development-builds/introduction/):

```bash
cd mobile
npx expo prebuild --platform android   # generates the native android/ project (git-ignored)
npx expo run:android                    # builds and installs the dev client on a device/emulator
```

(Or use `eas build --profile development --platform android` if you have EAS configured.) This matches the same limitation already noted for edge-to-edge status bar styling in this project — anything relying on native modules needs a dev/production build, not Expo Go.

## 4. What you can verify without a real Firebase project

| Capability | Needs real Firebase creds? |
|---|---|
| Permission prompt, device registration hitting `POST /notifications/register-device`, notification list/mark-read UI | No — works against the backend with `FIREBASE_*` unset; devices register, `NotificationsService.notify()` still saves the in-app record, delivery is just logged as skipped |
| Token-refresh listener, deep-link navigation on tap | No, as long as *some* notification exists to tap — trigger one via the wired hooks (create a user, change/reset a password) and tap it from the in-app list |
| An actual push arriving in the notification tray (foreground/background/terminated) | **Yes** — this is the one thing that cannot be faked; it requires a real Firebase project, a real `google-services.json`, real backend credentials, and a physical device or emulator with Google Play services |

Everything in this repo is implemented and wired end-to-end (see the module's own code comments for exactly which of the 13 workflow-event hooks are called from real business logic today vs. prepared for modules that don't have one yet). Only the last row above is something nobody can verify without supplying real, project-specific Firebase credentials.

## 5. iOS

Not wired today. `expo-notifications`' raw APNs device token (what `getDevicePushTokenAsync()` returns on iOS) isn't automatically registered with FCM the way the Android token is — that needs either FCM's APNs bridge configured in the Firebase console (with an uploaded APNs auth key) or a native `@react-native-firebase/messaging`-style integration. The mobile registration flow, `DevicePlatform.Ios` enum member, and backend delivery path are all already in place for when that's set up; only the iOS-side token wiring itself is outstanding.
