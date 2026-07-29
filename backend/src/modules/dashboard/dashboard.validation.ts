import type { z } from 'zod';
import { paginationQuerySchema } from '@shared/validators';

/**
 * Dashboard module — request validation schemas.
 */

export const pendingRequirementsQuerySchema = paginationQuerySchema;

export type PendingRequirementsQuery = z.infer<typeof pendingRequirementsQuerySchema>;
