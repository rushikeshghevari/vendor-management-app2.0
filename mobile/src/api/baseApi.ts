import { createApi } from '@reduxjs/toolkit/query/react';
import { axiosBaseQuery } from './axiosBaseQuery';

/**
 * Single RTK Query API slice for the whole app. Every module injects its
 * own endpoints into this via `baseApi.injectEndpoints(...)` (see
 * ARCHITECTURE.md) instead of creating a separate `createApi` per
 * feature, so the cache and tag graph stay unified.
 */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: axiosBaseQuery(),
  tagTypes: [
    'Auth',
    'Departments',
    'Users',
    'Requirements',
    'Quotations',
    'Director',
    'Vendors',
    'PurchaseOrders',
    'Grn',
    'Invoices',
    'Accounts',
    'Payments',
    'Dashboard',
    'Reports',
    'Notifications',
    'Settings',
  ],
  endpoints: () => ({}),
});
