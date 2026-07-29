/**
 * Central registry of persistent storage keys (SecureStore + AsyncStorage
 * via redux-persist), so a key is never typed as a raw string in more
 * than one place.
 *
 * Expo SecureStore keys may only contain alphanumeric characters, `.`,
 * `-`, and `_` — no `/`. All three keys stick to that restricted charset
 * even though only ACCESS_TOKEN/REFRESH_TOKEN go through SecureStore
 * (REDUX_PERSIST_ROOT goes through AsyncStorage, which has no such
 * restriction), so the format stays consistent across the object.
 */
export const StorageKeys = {
  ACCESS_TOKEN: 'vendor-management.access-token',
  REFRESH_TOKEN: 'vendor-management.refresh-token',
  REDUX_PERSIST_ROOT: 'vendor-management.persist-root',
  /** Non-secret — just the email address for "Remember me" prefill, stored via AsyncStorage, never SecureStore. */
  REMEMBERED_EMAIL: 'vendor-management.remembered-email',
  /** Vendor Portal's own tokens — kept under separate SecureStore keys from staff ACCESS_TOKEN/REFRESH_TOKEN so a staff session and a vendor session can never overwrite one another (see `api/vendorAxiosInstance.ts`). */
  VENDOR_ACCESS_TOKEN: 'vendor-management.vendor-access-token',
  VENDOR_REFRESH_TOKEN: 'vendor-management.vendor-refresh-token',
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];
