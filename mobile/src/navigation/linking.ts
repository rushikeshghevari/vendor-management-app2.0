import * as Linking from 'expo-linking';
import type { LinkingOptions } from '@react-navigation/native';
import type { RootStackParamList } from './types';

const prefix = Linking.createURL('/');

/**
 * Deep linking config, ready for universal/app links. `Main`'s nested
 * screens mirror `MainStackParamList` (see `navigation/types.ts`) for
 * every screen that's meaningful to link straight to — most importantly
 * `Notifications`, the fallback target `navigateToNotificationTarget`
 * (see `modules/notifications/utils/navigateToNotificationTarget.ts`)
 * resolves a push tap to when there's no more specific screen for its
 * entity type. Screens with no real-world reason to be linked to (the
 * Create/Edit forms, AuthDebug, ...) are deliberately left out rather than
 * wired for their own sake.
 */
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [prefix, 'vendormanagement://'],
  config: {
    screens: {
      Auth: 'auth',
      // Vendor Portal — the invitation email links straight to
      // `vendormanagement://vendor-register/:token` (see
      // `VendorInvitationService.invite`, backend); `vendor-login` is for a
      // returning vendor's own bookmark/shortcut.
      VendorAuth: {
        screens: {
          VendorRegister: 'vendor-register/:token',
          VendorLogin: 'vendor-login',
        },
      },
      VendorMain: {
        screens: {
          VendorDashboard: 'vendor-dashboard',
          VendorProfile: 'vendor-profile',
          VendorDocuments: 'vendor-documents',
        },
      },
      Main: {
        screens: {
          Tabs: {
            screens: {
              HomeTab: 'dashboard',
              RequirementsTab: 'requirements',
              VendorsTab: 'vendors',
              ReportsTab: 'reports',
            },
          },
          Notifications: 'notifications',
          DepartmentsList: 'departments',
          DepartmentDetails: 'departments/:departmentId',
          UsersList: 'users',
          UserDetails: 'users/:userId',
          Quotations: 'quotations',
          QuotationDetails: 'quotations/:quotationId',
          QuotationComparison: 'quotations/compare/:requirementId',
          PurchaseOrders: 'purchase-orders',
          Payments: 'payments',
          Profile: 'profile',
          Settings: 'settings',
        },
      },
    },
  },
};
