import type { RecordStatus } from '@shared/database';
import type { UserSortableField } from './users.constants';

/**
 * Users module — domain types.
 *
 * Decoupled from both the Mongoose document shape (`IUser`) and the HTTP
 * DTOs (`users.dto.ts`) — this is what `UsersService.list` actually
 * consumes, built by the controller from the validated (but still
 * HTTP-query-shaped) `UserListQuery`.
 */
export interface UserListFilters {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: RecordStatus | undefined;
  department?: string | undefined;
  role?: string | undefined;
  sortBy?: UserSortableField | undefined;
  sortOrder: 'asc' | 'desc';
}
