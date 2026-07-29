import type { RecordStatus } from '@shared/database';
import type { DepartmentSortableField } from './departments.constants';

/**
 * Departments module — domain types.
 *
 * Decoupled from both the Mongoose document shape (`IDepartment`) and the
 * HTTP DTOs (`departments.dto.ts`) — this is what `DepartmentsService`'s
 * `list` method actually consumes, built by the controller from the
 * validated (but still HTTP-query-shaped) `DepartmentListQuery`.
 */
export interface DepartmentListFilters {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: RecordStatus | undefined;
  sortBy?: DepartmentSortableField | undefined;
  sortOrder: 'asc' | 'desc';
}
