import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { secureStorage } from '@services/index';
import { StorageKeys } from '@constants/index';
import type { ApiSuccessResponse } from '@app-types/index';

// eslint-disable-next-line import/no-named-as-default-member -- axios's default export genuinely has a `.create` method; this is a known false positive for this package.
export const axiosInstance = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Registered by the store bootstrap (not imported statically here, to
 * avoid an axiosInstance ⇄ store import cycle) so a terminal auth failure
 * — refresh token itself rejected — can trigger a logout/session-expired
 * flow without this file depending on Redux directly.
 */
let onAuthFailure: (() => void) | null = null;
export function setOnAuthFailure(handler: () => void): void {
  onAuthFailure = handler;
}

axiosInstance.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const accessToken = await secureStorage.getItem(StorageKeys.ACCESS_TOKEN);

  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }

  return config;
});

/**
 * Refresh-on-401 flow: queues requests that arrive while a refresh is
 * already in flight so they retry once, rather than each firing its own
 * refresh call.
 */
let isRefreshing = false;
let pendingQueue: { resolve: (token: string | null) => void; reject: (err: unknown) => void }[] =
  [];

function flushQueue(error: unknown, token: string | null): void {
  pendingQueue.forEach(({ resolve, reject }) => (error ? reject(error) : resolve(token)));
  pendingQueue = [];
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await secureStorage.getItem(StorageKeys.REFRESH_TOKEN);
  if (!refreshToken) return null;

  // Refresh tokens rotate server-side on every use (backend Phase 5) — the
  // response carries a new refresh token too, which must be persisted or
  // the *next* refresh attempt will be rejected as reuse of a stale token.
  const { data } = await axios.post<
    ApiSuccessResponse<{ accessToken: string; refreshToken: string }>
  >(`${process.env.EXPO_PUBLIC_API_URL}/auth/refresh`, { refreshToken });

  await secureStorage.setItem(StorageKeys.ACCESS_TOKEN, data.data.accessToken);
  await secureStorage.setItem(StorageKeys.REFRESH_TOKEN, data.data.refreshToken);
  return data.data.accessToken;
}

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        pendingQueue.push({
          resolve: (token) => {
            if (token) originalRequest.headers.set('Authorization', `Bearer ${token}`);
            resolve(axiosInstance(originalRequest));
          },
          reject,
        });
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const newAccessToken = await refreshAccessToken();
      flushQueue(null, newAccessToken);

      if (newAccessToken) {
        originalRequest.headers.set('Authorization', `Bearer ${newAccessToken}`);
      }
      return axiosInstance(originalRequest);
    } catch (refreshError) {
      flushQueue(refreshError, null);
      await secureStorage.removeItem(StorageKeys.ACCESS_TOKEN);
      await secureStorage.removeItem(StorageKeys.REFRESH_TOKEN);
      onAuthFailure?.();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);
