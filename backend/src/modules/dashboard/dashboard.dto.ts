import type { PaginationMeta } from '@shared/helpers';

/**
 * Dashboard module — Data Transfer Objects.
 */

export interface DirectorDashboardSummaryDto {
  /** Requirements with at least one quotation submitted to the Director and no quotation Finalized yet — "remove the requirement from Pending" once one is. */
  pendingRequirements: number;
  /** Quotations currently Submitted — awaiting the Director's first decision (Select). */
  pendingQuotations: number;
  /** Quotations currently Selected — a winner has been picked but not yet Finalized. */
  waitingForDirectorDecision: number;
  /** Quotations Finalized today. */
  approvedToday: number;
  /** Quotations marked Not Selected today (directly, or demoted when a sibling was selected instead). */
  rejectedToday: number;
}

export type DirectorPendingRequirementStatus = 'AWAITING_SELECTION' | 'AWAITING_FINALIZATION';

export interface DirectorPendingRequirementDto {
  id: string;
  requirementNumber: string;
  title: string;
  department: { id: string; name: string } | null;
  submittedBy: { id: string; firstName: string; lastName: string } | null;
  /** Earliest time any of this requirement's quotations were submitted to the Director — `null` if that audit trail is unavailable. */
  submittedDate: Date | null;
  quotationCount: number;
  status: DirectorPendingRequirementStatus;
}

export interface DirectorPendingRequirementListDto {
  items: DirectorPendingRequirementDto[];
  meta: PaginationMeta;
}

export interface DepartmentDashboardSummaryDto {
  totalRequirements: number;
  draftRequirements: number;
  submittedRequirements: number;
  approvedQuotations: number;
  rejectedQuotations: number;
  pendingDirectorApproval: number;
  vendorRegistrationPending: number;
  vendorRegistrationCompleted: number;
  /** Purchase orders raised against this Department User's own requirements — draft or locked (Submitted onward), excluding Cancelled. */
  totalPurchaseOrders: number;
  draftPurchaseOrders: number;
}

export interface AccountsDashboardSummaryDto {
  pendingVendorVerification: number;
  vendorUpdateRequests: number;
  activeVendors: number;
  rejectedVendors: number;
  /** Company-wide, matching this dashboard's other counts — Accounts is read-only on purchase orders but needs the same visibility every other role gets. */
  totalPurchaseOrders: number;
}

export interface ApprovedQuotationDto {
  id: string;
  quotationNumber: string;
  requirementId: string;
  requirementName: string;
  selectedVendorId: string | null;
  selectedVendorName: string;
  approvalStatus: string;
  approvalDate: Date | null;
  currentVendorStatus: string;
  portalUrl: string | null;
  tokenExpiresAt: Date | null;
  tokenStatus: string | null;
}

export interface RecentActivityDto {
  id: string;
  title: string;
  description: string;
  entityType: string;
  entityId: string | null;
  performedBy: string;
  createdAt: Date;
}
