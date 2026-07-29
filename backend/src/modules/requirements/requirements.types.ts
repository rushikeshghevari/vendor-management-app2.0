import type { RequirementPriority, RequirementStatus } from './requirements.model';

/**
 * Requirements module — domain types.
 */
export interface RequirementListFilters {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: RequirementStatus | undefined;
  priority?: RequirementPriority | undefined;
  department?: string | undefined;
  /** "requirements I raised" vs. "requirements pending my HOD approval" — powers the mobile list's own tab/filter without two separate endpoints. */
  requestedBy?: string | undefined;
  pendingApprovalFor?: string | undefined;
}
