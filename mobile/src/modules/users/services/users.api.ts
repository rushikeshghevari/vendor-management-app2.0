import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse, PaginatedResult } from '@app-types/index';
import type {
  CreateUserRequest,
  CreateUserResult,
  ManagedUser,
  ResetPasswordResult,
  RoleOption,
  UpdateUserRequest,
  UserListParams,
  UserStatus,
} from '../types/users.types';

const USERS_URL = ApiEndpoints.users;

/**
 * Users module — RTK Query endpoints.
 *
 * Same list/detail cache-tag pattern as `departmentsApi` — the list query
 * tags every returned item plus a `LIST` sentinel so a create/update
 * anywhere invalidates exactly what needs refetching.
 */
export const usersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getUsers: builder.query<PaginatedResult<ManagedUser>, UserListParams | void>({
      query: (params) => ({ url: USERS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<PaginatedResult<ManagedUser>>) =>
        response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'Users' as const, id })),
              { type: 'Users' as const, id: 'LIST' },
            ]
          : [{ type: 'Users' as const, id: 'LIST' }],
    }),

    getUserById: builder.query<ManagedUser, string>({
      query: (id) => ({ url: `${USERS_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<ManagedUser>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Users', id }],
    }),

    getRoleOptions: builder.query<RoleOption[], void>({
      query: () => ({ url: `${USERS_URL}/roles`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<RoleOption[]>) => response.data,
    }),

    createUser: builder.mutation<CreateUserResult, CreateUserRequest>({
      query: (body) => ({ url: USERS_URL, method: 'POST', data: body }),
      transformResponse: (response: ApiSuccessResponse<CreateUserResult>) => response.data,
      invalidatesTags: [{ type: 'Users', id: 'LIST' }],
    }),

    updateUser: builder.mutation<ManagedUser, { id: string; data: UpdateUserRequest }>({
      query: ({ id, data }) => ({ url: `${USERS_URL}/${id}`, method: 'PUT', data }),
      transformResponse: (response: ApiSuccessResponse<ManagedUser>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Users', id },
        { type: 'Users', id: 'LIST' },
      ],
    }),

    updateUserStatus: builder.mutation<ManagedUser, { id: string; status: UserStatus }>({
      query: ({ id, status }) => ({
        url: `${USERS_URL}/${id}/status`,
        method: 'PATCH',
        data: { status },
      }),
      transformResponse: (response: ApiSuccessResponse<ManagedUser>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Users', id },
        { type: 'Users', id: 'LIST' },
      ],
    }),

    resetUserPassword: builder.mutation<ResetPasswordResult, string>({
      query: (id) => ({ url: `${USERS_URL}/${id}/reset-password`, method: 'POST' }),
      transformResponse: (response: ApiSuccessResponse<ResetPasswordResult>) => response.data,
    }),
  }),
});

export const {
  useGetUsersQuery,
  useGetUserByIdQuery,
  useGetRoleOptionsQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useUpdateUserStatusMutation,
  useResetUserPasswordMutation,
} = usersApi;
