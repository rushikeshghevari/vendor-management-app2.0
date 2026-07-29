/** Generic, transport-agnostic types shared across every module. */

export interface PaginatedResult<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export type SortOrder = 'asc' | 'desc';

/** Marker for documents that support soft delete instead of hard removal. */
export interface SoftDeletable {
  isDeleted: boolean;
  deletedAt?: Date | null;
}
