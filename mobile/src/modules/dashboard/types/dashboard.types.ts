/**
 * Dashboard module — domain types. Decoupled from the eventual API DTO —
 * `normalizeDashboardOverview`-style mapping (once the backend endpoint
 * exists) would bridge the two, the same pattern `auth.types.ts` uses.
 */

export type KpiId = 'requirements' | 'pendingApprovals' | 'activeVendors' | 'payments';

export interface KpiMetric {
  id: KpiId;
  label: string;
  value: number;
  /** Short trend caption, e.g. "+4 this week" — omitted when there's nothing meaningful to show. */
  changeLabel?: string;
}

export type PendingTaskType = 'requirement' | 'quotation' | 'purchase-order' | 'payment' | 'vendor';
export type TaskPriority = 'high' | 'medium' | 'low';

export interface PendingTask {
  id: string;
  type: PendingTaskType;
  title: string;
  subtitle: string;
  priority: TaskPriority;
  dueLabel: string;
}

export type ActivityType = 'approval' | 'submission' | 'comment' | 'status-change' | 'payment';

export interface ActivityItem {
  id: string;
  type: ActivityType;
  actor: string;
  action: string;
  target: string;
  timeLabel: string;
}

export interface DashboardOverview {
  kpis: KpiMetric[];
  pendingTasks: PendingTask[];
  recentActivity: ActivityItem[];
  unreadNotificationCount: number;
}

// ---- Director Dashboard --------------------------------------------------
//
// A read-only aggregation on top of the Draft -> Submitted -> Selected/Not
// Selected -> Finalized quotation workflow already owned by
// `modules/quotations` — see `backend/src/modules/dashboard/dashboard.dto.ts`.
// Every action a Director actually takes (Select/Finalize) stays on
// `QuotationDetailsScreen`; this slice only reads counts/lists on top of it.

export interface DirectorDashboardSummary {
  /** Requirements with at least one quotation submitted to the Director and none Finalized yet. */
  pendingRequirements: number;
  /** Quotations currently Submitted — awaiting the Director's first decision (Select). */
  pendingQuotations: number;
  /** Quotations currently Selected — a winner has been picked but not yet Finalized. */
  waitingForDirectorDecision: number;
  approvedToday: number;
  rejectedToday: number;
}

export type DirectorPendingRequirementStatus = 'AWAITING_SELECTION' | 'AWAITING_FINALIZATION';

export interface DirectorPendingRequirement {
  id: string;
  requirementNumber: string;
  title: string;
  department: { id: string; name: string } | null;
  submittedBy: { id: string; firstName: string; lastName: string } | null;
  submittedDate: string | null;
  quotationCount: number;
  status: DirectorPendingRequirementStatus;
}

export interface DirectorPendingRequirementListResult {
  items: DirectorPendingRequirement[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}
