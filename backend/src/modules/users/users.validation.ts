import { z } from 'zod';
import { RecordStatus } from '@shared/database';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { USER_SORTABLE_FIELDS } from './users.constants';

/**
 * Users module — request validation schemas.
 */

const firstNameSchema = z
  .string()
  .trim()
  .min(2, 'First name must be at least 2 characters')
  .max(50, 'First name must be at most 50 characters');

const lastNameSchema = z
  .string()
  .trim()
  .min(2, 'Last name must be at least 2 characters')
  .max(50, 'Last name must be at most 50 characters');

const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{10}$/, 'Mobile number must be 10 digits')
  .nullable();

const designationSchema = z
  .string()
  .trim()
  .max(100, 'Designation must be at most 100 characters')
  .nullable();

/** `employeeId` is intentionally excluded — backend-generated (see `UsersService.generateEmployeeId`), never supplied by the client. */
export const createUserSchema = z.object({
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  email: z.email(),
  phone: phoneSchema.optional(),
  department: objectIdSchema.nullable().optional(),
  role: objectIdSchema,
  designation: designationSchema.optional(),
});

/** `email`/`employeeId` are intentionally excluded — immutable once a user is created, same reasoning as `Department.code`. */
export const updateUserSchema = z
  .object({
    firstName: firstNameSchema.optional(),
    lastName: lastNameSchema.optional(),
    phone: phoneSchema.optional(),
    department: objectIdSchema.nullable().optional(),
    role: objectIdSchema.optional(),
    designation: designationSchema.optional(),
    status: z.enum(RecordStatus).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateUserStatusSchema = z.object({
  status: z.enum(RecordStatus),
});

export const userIdParamSchema = z.object({
  id: objectIdSchema,
});

export const userListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
  status: z.enum(RecordStatus).optional(),
  department: objectIdSchema.optional(),
  role: objectIdSchema.optional(),
  sortBy: z.enum(USER_SORTABLE_FIELDS).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type UserIdParam = z.infer<typeof userIdParamSchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
