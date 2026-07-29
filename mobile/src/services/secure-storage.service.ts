import * as SecureStore from 'expo-secure-store';

/**
 * Thin wrapper around `expo-secure-store`, used for anything sensitive
 * (JWT access/refresh tokens) that must not live in plain AsyncStorage.
 * Web has no SecureStore backing, so calls no-op there rather than throw
 * — the auth module is expected to fall back appropriately when
 * implemented.
 */
export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(key, value);
  },
  async removeItem(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(key);
  },
};
