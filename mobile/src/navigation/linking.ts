import * as Linking from 'expo-linking';
import { getStateFromPath as defaultGetStateFromPath, type LinkingOptions } from '@react-navigation/native';
import type { RootStackParamList } from './types';

const prefix = Linking.createURL('/');

function decodeTokenSegment(token: string): string {
  try {
    return decodeURIComponent(token);
  } catch {
    return token;
  }
}

/**
 * Deep linking config — supports universal/app links and direct URL parsing
 * for unauthenticated vendor onboarding portal links without requiring login.
 */
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [prefix, 'vendormanagement://'],
  config: {
    screens: {
      Auth: {
        screens: {
          Login: 'login',
          VendorRegister: 'vendor-portal/:token',
        },
      },
      VendorRegister: 'vendor/register/:token',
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
  getStateFromPath(path, options) {
    const cleanPath = path.replace(/^\/+/, '').replace(/\/+$/, '');
    const segments = cleanPath.replace(/[?#].*$/, '').split('/').filter(Boolean);

    if (segments.length >= 2) {
      const firstSegment = segments.at(0) ?? '';
      const secondSegment = segments.at(1) ?? '';

      if (firstSegment === 'vendor-portal' || firstSegment === 'vendor-register') {
        const token = segments.at(-1) ?? '';
        if (token && token !== 'vendor-portal' && token !== 'vendor-register') {
          return {
            routes: [
              {
                name: 'Auth',
                state: {
                  routes: [
                    {
                      name: 'VendorRegister',
                      params: { token: decodeTokenSegment(token) },
                    },
                  ],
                },
              },
            ],
          };
        }
      } else if (firstSegment === 'vendor' && secondSegment === 'register' && segments.length >= 3) {
        const token = segments.at(-1) ?? '';
        if (token && token !== 'register') {
          return {
            routes: [
              {
                name: 'Auth',
                state: {
                  routes: [
                    {
                      name: 'VendorRegister',
                      params: { token: decodeTokenSegment(token) },
                    },
                  ],
                },
              },
            ],
          };
        }
      }
    }
    return defaultGetStateFromPath(path, options);
  },
};
