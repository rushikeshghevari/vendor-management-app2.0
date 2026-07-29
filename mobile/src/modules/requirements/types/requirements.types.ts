/**
 * Requirements module — domain types. Mirrors
 * `backend/src/modules/requirements/requirements.dto.ts` exactly — the
 * backend already responds in this app's normalized shape.
 */

export type RequirementStatus =
  | 'DRAFT'
  | 'PENDING_HOD_APPROVAL'
  | 'HOD_REJECTED'
  | 'APPROVED'
  | 'QUOTATION_COLLECTION'
  | 'QUOTATION_COMPARISON'
  | 'QUOTATION_SELECTED'
  | 'PO_ISSUED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'CLOSED';

export type RequirementPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface DepartmentRef {
  id: string;
  name: string;
}

export interface CompanyRef {
  id: string;
  name: string;
}

export interface BranchRef {
  id: string;
  name: string;
}

export interface UserRef {
  id: string;
  firstName: string;
  lastName: string;
}

/** The requester's own profile, auto-filled server-side from `req.user` — see `RequirementsService.resolveActorProfile` (backend). Read-only everywhere on mobile. */
export interface RequirementRequesterRef extends UserRef {
  employeeId: string | null;
  email: string;
  role: { code: string; name: string };
}

export interface RequirementSummary {
  id: string;
  requirementNumber: string;
  title: string;
  status: RequirementStatus;
  priority: RequirementPriority;
  company: CompanyRef | null;
  branch: BranchRef | null;
  department: DepartmentRef | null;
  requiredByDate: string | null;
  createdAt: string;
}

export interface RequirementItem {
  id: string;
  itemName: string;
  description: string | null;
  category: string | null;
  quantity: number;
  unit: string;
  estimatedUnitPrice: number | null;
  specifications: Record<string, string>;
}

export interface RequirementApproval {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  user: UserRef | null;
  remarks: string | null;
  actionedAt: string | null;
}

export interface RequirementDetail extends RequirementSummary {
  description: string | null;
  requestedBy: RequirementRequesterRef | null;
  estimatedBudget: number | null;
  quotationValidityDays: number;
  submittedAt: string | null;
  hodApproval: RequirementApproval;
  items: RequirementItem[];
}

export interface RequirementListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: RequirementStatus;
  priority?: RequirementPriority;
  department?: string;
  mine?: boolean;
  pendingMyApproval?: boolean;
}

export interface RequirementListResult {
  items: RequirementSummary[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export interface RequirementItemInput {
  itemName: string;
  description?: string | null;
  category?: string | null;
  quantity: number;
  unit: string;
  estimatedUnitPrice?: number | null;
}

/** No `department`/`company`/`branch`/`requestedBy` field — "Smart Requirement Creation" derives all of them server-side from the authenticated user, never from client input (see `CreateRequirementScreen`'s read-only profile card). */
export interface CreateRequirementRequest {
  title: string;
  description?: string | null;
  priority?: RequirementPriority;
  requiredByDate?: string | null;
  estimatedBudget?: number | null;
  quotationValidityDays?: number;
  items: RequirementItemInput[];
}

export interface UpdateRequirementRequest {
  title?: string;
  description?: string | null;
  department?: string;
  priority?: RequirementPriority;
  requiredByDate?: string | null;
  estimatedBudget?: number | null;
  quotationValidityDays?: number;
}

export interface RejectRequirementRequest {
  remarks: string;
}
