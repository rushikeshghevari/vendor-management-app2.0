import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DashboardScreen } from '@modules/dashboard/screens';
import { RequirementsScreen } from '@modules/requirements/screens';
import { VendorsScreen } from '@modules/vendors/screens';
import { ReportsScreen } from '@modules/reports/screens';
import { BottomNavigation } from './BottomNavigation';
import type { BottomTabParamList } from './types';

const Tab = createBottomTabNavigator<BottomTabParamList>();

/**
 * Authenticated app shell's tab bar — 4 top-level destinations per the
 * Final Navigation Architecture (Profile and Notifications moved to the
 * AppHeader's avatar menu and bell icon instead of being tabs). Rendered
 * via the custom `BottomNavigation` tab bar for the rounded-top/shadow
 * "premium" appearance instead of React Navigation's default.
 */
export function BottomTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <BottomNavigation {...props} />}
    >
      <Tab.Screen name="HomeTab" component={DashboardScreen} options={{ title: 'Home' }} />
      <Tab.Screen
        name="RequirementsTab"
        component={RequirementsScreen}
        options={{ title: 'Requirements' }}
      />
      <Tab.Screen name="VendorsTab" component={VendorsScreen} options={{ title: 'Vendors' }} />
      <Tab.Screen name="ReportsTab" component={ReportsScreen} options={{ title: 'Reports' }} />
    </Tab.Navigator>
  );
}
