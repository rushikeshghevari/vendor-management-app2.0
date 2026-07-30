import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthDebugScreen } from '@modules/auth/screens';
import { DirectorDashboardScreen, DirectorRequirementReviewScreen } from '@modules/dashboard/screens';
import {
  AIReviewScreen,
  EditQuotationScreen,
  ManualQuotationEntryScreen,
  PdfViewerScreen,
  QuotationComparisonScreen,
  QuotationDetailsScreen,
  QuotationsScreen,
  UploadQuotationScreen,
} from '@modules/quotations/screens';
import { PurchaseOrderDetailsScreen, PurchaseOrdersScreen } from '@modules/purchase-orders/screens';
import { GrnDetailsScreen, GrnListScreen, RecordGrnScreen } from '@modules/grn/screens';
import { CreateInvoiceScreen, InvoiceDetailsScreen, InvoiceListScreen } from '@modules/invoices/screens';
import { CreatePaymentScreen, PaymentDetailsScreen, PaymentsScreen } from '@modules/payments/screens';
import { NotificationsScreen } from '@modules/notifications/screens';
import { usePushNotifications } from '@modules/notifications/hooks';
import { SettingsScreen } from '@modules/settings/screens';
import {
  CreateDepartmentScreen,
  DepartmentDetailsScreen,
  DepartmentsListScreen,
  EditDepartmentScreen,
} from '@modules/departments/screens';
import {
  CreateUserScreen,
  EditUserScreen,
  UserDetailsScreen,
  UsersListScreen,
} from '@modules/users/screens';
import { CreateRequirementScreen, RequirementDetailsScreen } from '@modules/requirements/screens';
import { CreateVendorScreen, VendorDetailsScreen } from '@modules/vendors/screens';
import {
  AboutApplicationScreen,
  AppSettingsScreen,
  ChangePasswordScreen,
  HelpSupportScreen,
  ProfileScreen,
} from '@modules/accounts/screens';
import { BottomTabs } from './BottomTabs';
import type { MainStackParamList } from './types';

const Stack = createNativeStackNavigator<MainStackParamList>();

/**
 * Authenticated stack, wrapping the tab bar so screens reached outside the
 * 4 bottom tabs can be pushed on top of it: the dashboard's quick-action
 * destinations (Quotations/PurchaseOrders/Payments), the AppHeader's bell
 * icon (Notifications), and its avatar ProfileMenu (Profile/
 * ChangePassword/Settings/HelpSupport/AboutApp). Settings itself then
 * pushes AppSettings for its own "App Settings" row.
 */
export function MainStack() {
  usePushNotifications();

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName="Tabs">
      <Stack.Screen name="Tabs" component={BottomTabs} />
      <Stack.Screen name="Quotations" component={QuotationsScreen} />
      <Stack.Screen name="QuotationDetails" component={QuotationDetailsScreen} />
      <Stack.Screen name="PdfViewer" component={PdfViewerScreen} />
      <Stack.Screen name="UploadQuotation" component={UploadQuotationScreen} />
      <Stack.Screen name="AIReviewQuotation" component={AIReviewScreen} />
      <Stack.Screen name="ManualQuotationEntry" component={ManualQuotationEntryScreen} />
      <Stack.Screen name="EditQuotation" component={EditQuotationScreen} />
      <Stack.Screen name="QuotationComparison" component={QuotationComparisonScreen} />
      <Stack.Screen name="DirectorDashboard" component={DirectorDashboardScreen} />
      <Stack.Screen name="DirectorRequirementReview" component={DirectorRequirementReviewScreen} />
      <Stack.Screen name="PurchaseOrders" component={PurchaseOrdersScreen} />
      <Stack.Screen name="PurchaseOrderDetails" component={PurchaseOrderDetailsScreen} />
      <Stack.Screen name="GrnList" component={GrnListScreen} />
      <Stack.Screen name="GrnDetails" component={GrnDetailsScreen} />
      <Stack.Screen name="RecordGrn" component={RecordGrnScreen} />
      <Stack.Screen name="InvoiceList" component={InvoiceListScreen} />
      <Stack.Screen name="InvoiceDetails" component={InvoiceDetailsScreen} />
      <Stack.Screen name="CreateInvoice" component={CreateInvoiceScreen} />
      <Stack.Screen name="Payments" component={PaymentsScreen} />
      <Stack.Screen name="PaymentDetails" component={PaymentDetailsScreen} />
      <Stack.Screen name="CreatePayment" component={CreatePaymentScreen} />
      <Stack.Screen name="DepartmentsList" component={DepartmentsListScreen} />
      <Stack.Screen name="DepartmentDetails" component={DepartmentDetailsScreen} />
      <Stack.Screen name="CreateDepartment" component={CreateDepartmentScreen} />
      <Stack.Screen name="EditDepartment" component={EditDepartmentScreen} />
      <Stack.Screen name="UsersList" component={UsersListScreen} />
      <Stack.Screen name="UserDetails" component={UserDetailsScreen} />
      <Stack.Screen name="CreateUser" component={CreateUserScreen} />
      <Stack.Screen name="EditUser" component={EditUserScreen} />
      <Stack.Screen name="CreateRequirement" component={CreateRequirementScreen} />
      <Stack.Screen name="RequirementDetails" component={RequirementDetailsScreen} />
      <Stack.Screen name="CreateVendor" component={CreateVendorScreen} />
      <Stack.Screen name="VendorDetails" component={VendorDetailsScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="AppSettings" component={AppSettingsScreen} />
      <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
      <Stack.Screen name="AboutApp" component={AboutApplicationScreen} />
      <Stack.Screen name="AuthDebug" component={AuthDebugScreen} />
    </Stack.Navigator>
  );
}
