import { z } from 'zod';
import { RecordStatus } from '@shared/database';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { DEPARTMENT_SORTABLE_FIELDS } from './departments.constants';

/**
 * Departments module — request validation schemas.
 */

const nameSchema = z
  .string()
  .trim()
  .min(2, 'Department name must be at least 2 characters')
  .max(100, 'Department name must be at most 100 characters');

const descriptionSchema = z
  .string()
  .trim()
  .max(500, 'Description must be at most 500 characters')
  .nullable();

/** `code` is intentionally excluded — backend-generated from `name` (see `DepartmentsService.generateDepartmentCode`), never supplied by the client. */
export const createDepartmentSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.optional(),
  hod: objectIdSchema.nullable().optional(),
});

/** `code` is intentionally excluded — immutable once a department is created (it's the identifier other modules reference it by). */
export const updateDepartmentSchema = z
  .object({
    name: nameSchema.optional(),
    description: descriptionSchema.optional(),
    status: z.enum(RecordStatus).optional(),
    hod: objectIdSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateDepartmentStatusSchema = z.object({
  status: z.enum(RecordStatus),
});

export const departmentIdParamSchema = z.object({
  id: objectIdSchema,
});

export const departmentListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
  status: z.enum(RecordStatus).optional(),
  sortBy: z.enum(DEPARTMENT_SORTABLE_FIELDS).optional(),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
export type UpdateDepartmentStatusInput = z.infer<typeof updateDepartmentStatusSchema>;
export type DepartmentIdParam = z.infer<typeof departmentIdParamSchema>;
export type DepartmentListQuery = z.infer<typeof departmentListQuerySchema>;
