import { ApiEndpoints, baseApi, type AxiosBaseQueryError } from '@api/index';
import { secureStorage } from '@services/index';
import { StorageKeys } from '@constants/index';
import type { AuthenticatedUser, ApiSuccessResponse } from '@app-types/index';
import { clearCredentials, setCredentials } from '@store/slices/auth.slice';
import { notificationsApi } from '@modules/notifications';
import { getStableDeviceId } from '@modules/notifications/utils/deviceId';
import {
  normalizeAuthUser,
  type ChangePasswordRequest,
  type ChangePasswordResponseData,
  type LoginRequest,
  type LoginResponseData,
  type RawAuthUser,
  type RefreshResponseData,
} from '../types/auth.types';

const AUTH_URL = ApiEndpoints.auth;

/**
 * Auth module — RTK Query endpoints.
 *
 * `login`/`getMe`/`changePassword` go through the normal `query` +
 * `axiosBaseQuery` path (the access token is already attached
 * automatically by `axiosInstance`'s request interceptor). `logout`/
 * `refreshToken` use `queryFn` instead because they need to read the
 * refresh token out of SecureStore *before* the request body can even be
 * built — something a plain synchronous `query()` can't do.
 */
export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<LoginResponseData, LoginRequest>({
      query: (body) => ({ url: `${AUTH_URL}/login`, method: 'POST', data: body }),
      transformResponse: (response: ApiSuccessResponse<LoginResponseData>) => response.data,
      onQueryStarted: async (_arg, { queryFulfilled, dispatch }) => {
        const { data } = await queryFulfilled;
        await secureStorage.setItem(StorageKeys.ACCESS_TOKEN, data.accessToken);
        await secureStorage.setItem(StorageKeys.REFRESH_TOKEN, data.refreshToken);
        dispatch(setCredentials({ user: normalizeAuthUser(data.user) }));
      },
      invalidatesTags: ['Auth'],
    }),

    logout: builder.mutation<null, void>({
      queryFn: async (_arg, _api, _extraOptions, baseQuery) => {
        const refreshToken = await secureStorage.getItem(StorageKeys.REFRESH_TOKEN);
        const result = await baseQuery({
          url: `${AUTH_URL}/logout`,
          method: 'POST',
          data: { refreshToken },
        });
        if (result.error) {
          return { error: result.error as AxiosBaseQueryError };
        }
        // RTK Query's dev-mode validator treats `{ data: undefined }` as an
        // invalid queryFn result (it can't tell "no data" from "forgot to
        // return anything"), even though `void` is otherwise the correct
        // type for a logout response — return `null` instead.
        return { data: null };
      },
      onQueryStarted: async (_arg, { queryFulfilled, dispatch }) => {
        try {
          await queryFulfilled;
          // Best-effort, and only reachable while the access token used to
          // register this device is still valid — must run before the
          // `finally` block below clears it. A failure here (never
          // registered, already-expired token) isn't worth blocking logout
          // over; the row is otherwise cleaned up passively the next time a
          // push to it comes back as an invalid-token error server-side.
          try {
            const deviceId = await getStableDeviceId();
            if (deviceId) {
              await dispatch(
                notificationsApi.endpoints.unregisterDevice.initiate({ deviceId }),
              ).unwrap();
            }
          } catch {
            // See comment above — intentionally swallowed.
          }
        } finally {
          // Local session ends regardless of whether the server call
          // succeeded — an already-expired access token shouldn't strand
          // the user in a "logged in" UI they can no longer act on.
          await secureStorage.removeItem(StorageKeys.ACCESS_TOKEN);
          await secureStorage.removeItem(StorageKeys.REFRESH_TOKEN);
          dispatch(clearCredentials());
          dispatch(baseApi.util.resetApiState());
        }
      },
    }),

    getMe: builder.query<AuthenticatedUser, void>({
      query: () => ({ url: `${AUTH_URL}/me`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<RawAuthUser>) =>
        normalizeAuthUser(response.data),
      providesTags: ['Auth'],
    }),

    refreshToken: builder.mutation<RefreshResponseData, void>({
      queryFn: async (_arg, _api, _extraOptions, baseQuery) => {
        const refreshToken = await secureStorage.getItem(StorageKeys.REFRESH_TOKEN);
        if (!refreshToken) {
          return { error: { status: 401, message: 'No refresh token stored' } };
        }

        const result = await baseQuery({
          url: `${AUTH_URL}/refresh`,
          method: 'POST',
          data: { refreshToken },
        });
        if (result.error) {
          return { error: result.error as AxiosBaseQueryError };
        }

        const body = result.data as ApiSuccessResponse<RefreshResponseData>;
        return { data: body.data };
      },
      onQueryStarted: async (_arg, { queryFulfilled }) => {
        const { data } = await queryFulfilled;
        await secureStorage.setItem(StorageKeys.ACCESS_TOKEN, data.accessToken);
        await secureStorage.setItem(StorageKeys.REFRESH_TOKEN, data.refreshToken);
      },
    }),

    changePassword: builder.mutation<ChangePasswordResponseData, ChangePasswordRequest>({
      query: (body) => ({ url: `${AUTH_URL}/change-password`, method: 'POST', data: body }),
      transformResponse: (response: ApiSuccessResponse<ChangePasswordResponseData>) =>
        response.data,
      onQueryStarted: async (_arg, { queryFulfilled, dispatch }) => {
        const { data } = await queryFulfilled;
        // A fresh, unflagged token pair — persist it the same way `login`
        // does so the app keeps working on this same session instead of
        // being logged out (the old refresh token was just revoked
        // server-side as part of the change).
        await secureStorage.setItem(StorageKeys.ACCESS_TOKEN, data.accessToken);
        await secureStorage.setItem(StorageKeys.REFRESH_TOKEN, data.refreshToken);
        dispatch(setCredentials({ user: normalizeAuthUser(data.user) }));
      },
      invalidatesTags: ['Auth'],
    }),
  }),
});

export const {
  useLoginMutation,
  useLogoutMutation,
  useGetMeQuery,
  useLazyGetMeQuery,
  useRefreshTokenMutation,
  useChangePasswordMutation,
} = authApi;
