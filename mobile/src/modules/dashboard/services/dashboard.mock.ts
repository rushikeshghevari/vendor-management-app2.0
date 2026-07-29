import type { DashboardOverview } from '../types/dashboard.types';

/**
 * Stand-in for `GET /dashboard/overview`, which doesn't exist yet
 * (`backend/src/modules/dashboard` is still skeleton — see its
 * `dashboard.routes.ts`). Shaped exactly like the real response will be,
 * so swapping `dashboard.api.ts`'s `queryFn` for a real `query` later
 * requires no change on the consuming side.
 */
export const MOCK_DASHBOARD_OVERVIEW: DashboardOverview = {
  kpis: [
    { id: 'requirements', label: 'Requirements', value: 24, changeLabel: '+4 this week' },
    { id: 'pendingApprovals', label: 'Pending Approvals', value: 7, changeLabel: '3 due today' },
    { id: 'activeVendors', label: 'Active Vendors', value: 58, changeLabel: '+2 this month' },
    { id: 'payments', label: 'Payments', value: 12, changeLabel: '₹4.2L pending' },
  ],
  pendingTasks: [
    {
      id: 'task-1',
      type: 'requirement',
      title: 'Office furniture — Procurement dept.',
      subtitle: 'Submitted by Rohan Mehta · ₹85,000',
      priority: 'high',
      dueLabel: 'Due today',
    },
    {
      id: 'task-2',
      type: 'quotation',
      title: 'Quotation comparison — Network hardware',
      subtitle: '3 vendor quotes ready for review',
      priority: 'high',
      dueLabel: 'Due today',
    },
    {
      id: 'task-3',
      type: 'purchase-order',
      title: 'PO-2026-0148 approval',
      subtitle: 'Steel Traders Pvt. Ltd. · ₹1,20,000',
      priority: 'medium',
      dueLabel: 'Due in 2 days',
    },
    {
      id: 'task-4',
      type: 'payment',
      title: 'Payment release — Invoice INV-9921',
      subtitle: 'Bright Logistics · ₹46,500',
      priority: 'medium',
      dueLabel: 'Due in 3 days',
    },
    {
      id: 'task-5',
      type: 'vendor',
      title: 'New vendor onboarding review',
      subtitle: 'Apex Industrial Supplies — KYC submitted',
      priority: 'low',
      dueLabel: 'Due in 5 days',
    },
  ],
  recentActivity: [
    {
      id: 'activity-1',
      type: 'approval',
      actor: 'Priya Sharma',
      action: 'approved',
      target: 'Requirement REQ-1042',
      timeLabel: '12 minutes ago',
    },
    {
      id: 'activity-2',
      type: 'submission',
      actor: 'Amit Verma',
      action: 'submitted',
      target: 'Quotation for Office Furniture',
      timeLabel: '1 hour ago',
    },
    {
      id: 'activity-3',
      type: 'payment',
      actor: 'Accounts Team',
      action: 'released payment for',
      target: 'Invoice INV-9908',
      timeLabel: '3 hours ago',
    },
    {
      id: 'activity-4',
      type: 'status-change',
      actor: 'System',
      action: 'moved',
      target: 'PO-2026-0146 to Delivered',
      timeLabel: 'Yesterday',
    },
    {
      id: 'activity-5',
      type: 'comment',
      actor: 'Sana Iyer',
      action: 'commented on',
      target: 'Vendor Apex Industrial Supplies',
      timeLabel: 'Yesterday',
    },
  ],
  unreadNotificationCount: 5,
};
