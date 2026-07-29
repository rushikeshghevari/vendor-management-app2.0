import type { RecordStatus } from '@shared/database';
import type { PaginationMeta } from '@shared/helpers';

/**
 * Users module — Data Transfer Objects.
 *
 * Request payload shapes are the validation schemas' inferred types (see
 * `users.validation.ts`) — these cover the response side, kept
 * independent of the Mongoose document shape. `passwordHash`/`sessions`/
 * reset-token fields never appear here at all (unlike the model's own
 * `toJSON`, which merely strips them after the fact).
 */

export interface UserRoleDto {
  id: string;
  name: string;
  code: string;
}

export interface UserDepartmentDto {
  id: string;
  name: string;
  code: string;
}

export interface UserCompanyDto {
  id: string;
  name: string;
}

export interface UserBranchDto {
  id: string;
  name: string;
}

export interface UserResponseDto {
  id: string;
  employeeId: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  company: UserCompanyDto;
  branch: UserBranchDto | null;
  department: UserDepartmentDto | null;
  role: UserRoleDto;
  designation: string | null;
  status: RecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserListResponseDto {
  items: UserResponseDto[];
  meta: PaginationMeta;
}

export interface CreateUserResponseDto {
  user: UserResponseDto;
  /** Shown to the admin exactly once — there's no email delivery wired up yet (see `shared/email/email.provider.ts`), so this is the only way the new user learns their password. */
  temporaryPassword: string;
}

export interface ResetPasswordResponseDto {
  temporaryPassword: string;
}

export interface RoleOptionDto {
  id: string;
  name: string;
  code: string;
}
