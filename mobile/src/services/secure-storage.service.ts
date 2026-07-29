import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Thin wrapper around `expo-secure-store`, used for anything sensitive
 * (JWT access/refresh tokens).
 * On Web, `expo-secure-store` is not available, so it seamlessly falls back
 * to `localStorage`.
 */
export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      try {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      } catch {
        return null;
      }
    }
    return SecureStore.getItemAsync(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, value);
        }
      } catch {
        // ignore private browsing or quota errors
      }
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(key);
        }
      } catch {
        // ignore errors
      }
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};
