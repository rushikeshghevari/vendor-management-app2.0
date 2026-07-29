import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from '@shared/validators';
import { RequirementPriority, RequirementStatus } from './requirements.model';
import { REQUIREMENT_SORTABLE_FIELDS } from './requirements.constants';

/**
 * Requirements module — request validation schemas.
 */

const specificationsSchema = z.record(z.string(), z.string()).optional();

export const requirementItemInputSchema = z.object({
  itemName: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().max(100).nullable().optional(),
  quantity: z.coerce.number().int().positive(),
  unit: z.string().trim().min(1).max(20),
  estimatedUnitPrice: z.coerce.number().nonnegative().nullable().optional(),
  specifications: specificationsSchema,
});

/**
 * `department`/`branch`/`company`/`requestedBy`/`createdBy` are
 * deliberately absent — "Smart Requirement Creation" derives every one of
 * them from the authenticated actor (`RequirementsService.create`), never
 * from client input. Even if an older client still sends a `department`
 * field, zod strips unknown keys by default, so it's silently ignored
 * rather than trusted.
 */
export const createRequirementSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  priority: z.enum(RequirementPriority).optional(),
  requiredByDate: z.coerce.date().nullable().optional(),
  estimatedBudget: z.coerce.number().nonnegative().nullable().optional(),
  quotationValidityDays: z.coerce.number().int().positive().optional(),
  items: z.array(requirementItemInputSchema).min(1, 'At least one item is required'),
});

export const updateRequirementSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    department: objectIdSchema.optional(),
    priority: z.enum(RequirementPriority).optional(),
    requiredByDate: z.coerce.date().nullable().optional(),
    estimatedBudget: z.coerce.number().nonnegative().nullable().optional(),
    quotationValidityDays: z.coerce.number().int().positive().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export const addRequirementItemSchema = requirementItemInputSchema;

export const updateRequirementItemSchema = requirementItemInputSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field must be provided' },
);

export const rejectRequirementSchema = z.object({
  remarks: z.string().trim().min(1, 'A reason is required'),
});

export const requirementIdParamSchema = z.object({
  id: objectIdSchema,
});

export const requirementItemParamSchema = z.object({
  id: objectIdSchema,
  itemId: objectIdSchema,
});

export const requirementListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
  status: z.enum(RequirementStatus).optional(),
  priority: z.enum(RequirementPriority).optional(),
  department: objectIdSchema.optional(),
  mine: z.coerce.boolean().optional(),
  pendingMyApproval: z.coerce.boolean().optional(),
  sortBy: z.enum(REQUIREMENT_SORTABLE_FIELDS).optional(),
});

export type RequirementItemInput = z.infer<typeof requirementItemInputSchema>;
export type CreateRequirementInput = z.infer<typeof createRequirementSchema>;
export type UpdateRequirementInput = z.infer<typeof updateRequirementSchema>;
export type UpdateRequirementItemInput = z.infer<typeof updateRequirementItemSchema>;
export type RejectRequirementInput = z.infer<typeof rejectRequirementSchema>;
export type RequirementIdParam = z.infer<typeof requirementIdParamSchema>;
export type RequirementItemParam = z.infer<typeof requirementItemParamSchema>;
export type RequirementListQuery = z.infer<typeof requirementListQuerySchema>;
