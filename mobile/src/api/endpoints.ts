/**
 * Central registry of API path segments, mirroring the backend's module
 * mount points (`backend/src/modules/index.ts`). Module API slices build
 * their endpoint URLs from these instead of hardcoding path strings.
 */
export const ApiEndpoints = {
  auth: '/auth',
  departments: '/departments',
  users: '/users',
  requirements: '/requirements',
  quotations: '/quotations',
  director: '/director',
  vendors: '/vendors',
  purchaseOrders: '/purchase-orders',
  grn: '/grn',
  invoices: '/invoices',
  accounts: '/accounts',
  payments: '/payments',
  dashboard: '/dashboard',
  reports: '/reports',
  notifications: '/notifications',
  settings: '/settings',
} as const;
