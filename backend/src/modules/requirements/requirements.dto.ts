import type { ApprovalActionStatus } from '@shared/database';
import type { PaginationMeta } from '@shared/helpers';
import type { RequirementPriority, RequirementStatus } from './requirements.model';

/**
 * Requirements module — Data Transfer Objects.
 */

export interface RequirementSummaryDto {
  id: string;
  requirementNumber: string;
  title: string;
  status: RequirementStatus;
  priority: RequirementPriority;
  company: { id: string; name: string } | null;
  branch: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  requiredByDate: Date | null;
  createdAt: Date;
}

export interface RequirementItemSummaryDto {
  id: string;
  itemName: string;
  description: string | null;
  category: string | null;
  quantity: number;
  unit: string;
  estimatedUnitPrice: number | null;
  specifications: Record<string, string>;
}

export interface RequirementApprovalDto {
  status: ApprovalActionStatus;
  user: { id: string; firstName: string; lastName: string } | null;
  remarks: string | null;
  actionedAt: Date | null;
}

export interface RequirementRequesterDto {
  id: string;
  firstName: string;
  lastName: string;
  employeeId: string | null;
  email: string;
  role: { code: string; name: string };
}

export interface RequirementDetailDto extends RequirementSummaryDto {
  description: string | null;
  requestedBy: RequirementRequesterDto | null;
  estimatedBudget: number | null;
  quotationValidityDays: number;
  submittedAt: Date | null;
  hodApproval: RequirementApprovalDto;
  items: RequirementItemSummaryDto[];
}

export interface RequirementListResponseDto {
  items: RequirementSummaryDto[];
  meta: PaginationMeta;
}
