import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse } from '@app-types/index';
import type {
  AppNotification,
  NotificationListParams,
  NotificationListResult,
  RegisterDeviceRequest,
  RegisteredDevice,
} from '../types/notifications.types';

const NOTIFICATIONS_URL = ApiEndpoints.notifications;

/**
 * Notifications module — RTK Query endpoints.
 *
 * `registerDevice`/`unregisterDevice` don't invalidate `'Notifications'`
 * (devices and notification records are different resources sharing this
 * module's URL prefix) — only the list/mark-read endpoints touch that tag,
 * same list/detail + `LIST` sentinel pattern as `departments.api.ts`.
 */
export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifications: builder.query<NotificationListResult, NotificationListParams | void>({
      query: (params) => ({ url: NOTIFICATIONS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<NotificationListResult>) => response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'Notifications' as const, id })),
              { type: 'Notifications' as const, id: 'LIST' },
            ]
          : [{ type: 'Notifications' as const, id: 'LIST' }],
    }),

    markNotificationRead: builder.mutation<AppNotification, string>({
      query: (id) => ({ url: `${NOTIFICATIONS_URL}/${id}/read`, method: 'PATCH' }),
      transformResponse: (response: ApiSuccessResponse<AppNotification>) => response.data,
      invalidatesTags: (_result, _error, id) => [
        { type: 'Notifications', id },
        { type: 'Notifications', id: 'LIST' },
      ],
    }),

    markAllNotificationsRead: builder.mutation<{ modifiedCount: number }, void>({
      query: () => ({ url: `${NOTIFICATIONS_URL}/read-all`, method: 'PATCH' }),
      transformResponse: (response: ApiSuccessResponse<{ modifiedCount: number }>) => response.data,
      invalidatesTags: [{ type: 'Notifications', id: 'LIST' }],
    }),

    registerDevice: builder.mutation<RegisteredDevice, RegisterDeviceRequest>({
      query: (body) => ({ url: `${NOTIFICATIONS_URL}/register-device`, method: 'POST', data: body }),
      transformResponse: (response: ApiSuccessResponse<RegisteredDevice>) => response.data,
    }),

    unregisterDevice: builder.mutation<void, { deviceId: string }>({
      query: (body) => ({
        url: `${NOTIFICATIONS_URL}/unregister-device`,
        method: 'DELETE',
        data: body,
      }),
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useRegisterDeviceMutation,
  useUnregisterDeviceMutation,
} = notificationsApi;
