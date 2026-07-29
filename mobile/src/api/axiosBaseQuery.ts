import type { BaseQueryFn } from '@reduxjs/toolkit/query';
import type { AxiosError, AxiosRequestConfig } from 'axios';
import { axiosInstance } from './axiosInstance';

export interface AxiosBaseQueryError {
  status: number | undefined;
  message: string;
  errors?: unknown[];
}

/**
 * Adapts the shared Axios instance (with its auth/refresh interceptors)
 * to RTK Query's `BaseQueryFn` contract, so every module's API slice
 * shares one HTTP client instead of RTK Query's default `fetch`.
 */
export function axiosBaseQuery(): BaseQueryFn<
  {
    url: string;
    method?: AxiosRequestConfig['method'];
    data?: unknown;
    params?: unknown;
    /** Overrides the instance default (`application/json`) — needed for multipart uploads (see `modules/quotations/services/quotations.api.ts`), since React Native's networking layer isn't axios's "standard browser env" and won't auto-strip a stale JSON Content-Type off a `FormData` body the way a real browser does. */
    headers?: AxiosRequestConfig['headers'];
    /** Set to `'text'` for endpoints that return a non-JSON body (e.g. the comparison CSV export) — the instance default of `'json'` would otherwise try (and fail) to parse it. */
    responseType?: AxiosRequestConfig['responseType'];
  },
  unknown,
  AxiosBaseQueryError
> {
  return async ({ url, method = 'GET', data, params, headers, responseType }) => {
    try {
      const result = await axiosInstance.request({ url, method, data, params, headers, responseType });
      return { data: result.data };
    } catch (err) {
      const error = err as AxiosError<{ message?: string; errors?: unknown[] }>;
      return {
        error: {
          status: error.response?.status,
          message: error.response?.data?.message ?? error.message,
          errors: error.response?.data?.errors,
        },
      };
    }
  };
}
