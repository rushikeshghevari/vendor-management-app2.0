import { ApiEndpoints, baseApi } from '@api/index';
import type { ApiSuccessResponse, PaginatedResult } from '@app-types/index';
import type {
  CreateDepartmentRequest,
  Department,
  DepartmentListParams,
  DepartmentStatus,
  UpdateDepartmentRequest,
} from '../types/departments.types';

const DEPARTMENTS_URL = ApiEndpoints.departments;

/**
 * Departments module — RTK Query endpoints.
 *
 * The list query tags every returned item plus a `LIST` sentinel (the
 * standard RTK Query list/detail cache pattern) so a create/update
 * anywhere invalidates exactly what needs refetching — the list itself,
 * and that one item's own detail cache if it's open elsewhere.
 */
export const departmentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDepartments: builder.query<PaginatedResult<Department>, DepartmentListParams | void>({
      query: (params) => ({ url: DEPARTMENTS_URL, method: 'GET', params: params ?? undefined }),
      transformResponse: (response: ApiSuccessResponse<PaginatedResult<Department>>) =>
        response.data,
      providesTags: (result) =>
        result
          ? [
              ...result.items.map(({ id }) => ({ type: 'Departments' as const, id })),
              { type: 'Departments' as const, id: 'LIST' },
            ]
          : [{ type: 'Departments' as const, id: 'LIST' }],
    }),

    getDepartmentById: builder.query<Department, string>({
      query: (id) => ({ url: `${DEPARTMENTS_URL}/${id}`, method: 'GET' }),
      transformResponse: (response: ApiSuccessResponse<Department>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Departments', id }],
    }),

    createDepartment: builder.mutation<Department, CreateDepartmentRequest>({
      query: (body) => ({ url: DEPARTMENTS_URL, method: 'POST', data: body }),
      transformResponse: (response: ApiSuccessResponse<Department>) => response.data,
      invalidatesTags: [{ type: 'Departments', id: 'LIST' }],
    }),

    updateDepartment: builder.mutation<Department, { id: string; data: UpdateDepartmentRequest }>({
      query: ({ id, data }) => ({ url: `${DEPARTMENTS_URL}/${id}`, method: 'PUT', data }),
      transformResponse: (response: ApiSuccessResponse<Department>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Departments', id },
        { type: 'Departments', id: 'LIST' },
      ],
    }),

    updateDepartmentStatus: builder.mutation<Department, { id: string; status: DepartmentStatus }>({
      query: ({ id, status }) => ({
        url: `${DEPARTMENTS_URL}/${id}/status`,
        method: 'PATCH',
        data: { status },
      }),
      transformResponse: (response: ApiSuccessResponse<Department>) => response.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Departments', id },
        { type: 'Departments', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useGetDepartmentsQuery,
  useGetDepartmentByIdQuery,
  useCreateDepartmentMutation,
  useUpdateDepartmentMutation,
  useUpdateDepartmentStatusMutation,
} = departmentsApi;
