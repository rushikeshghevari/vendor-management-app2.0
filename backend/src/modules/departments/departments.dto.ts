import type { RecordStatus } from '@shared/database';
import type { PaginationMeta } from '@shared/helpers';

/**
 * Departments module — Data Transfer Objects.
 *
 * Request payload shapes are the validation schemas' inferred types (see
 * `departments.validation.ts`) — these cover the response side, kept
 * independent of the Mongoose document shape.
 */

export interface DepartmentHeadDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface DepartmentResponseDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  hod: DepartmentHeadDto | null;
  status: RecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface DepartmentListResponseDto {
  items: DepartmentResponseDto[];
  meta: PaginationMeta;
}
