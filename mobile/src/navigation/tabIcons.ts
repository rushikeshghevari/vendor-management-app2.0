import {
  BarChart3,
  Building2,
  ClipboardList,
  LayoutGrid,
  type LucideIcon,
} from 'lucide-react-native';
import type { BottomTabParamList } from './types';

/** Shared by `BottomTabs` (screen registration) and `BottomNavigation` (custom tab bar rendering) — kept in its own module so neither has to import the other. */
export const TAB_ICON: Record<keyof BottomTabParamList, LucideIcon> = {
  HomeTab: LayoutGrid,
  RequirementsTab: ClipboardList,
  VendorsTab: Building2,
  ReportsTab: BarChart3,
};
