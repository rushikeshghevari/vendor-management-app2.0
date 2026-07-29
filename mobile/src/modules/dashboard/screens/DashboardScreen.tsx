import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Building2,
  Clock,
  ClipboardList,
  FilePlus2,
  FileSpreadsheet,
  LayoutDashboard,
  ShoppingCart,
  UserPlus,
  UserRoundPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import {
  EmptyState,
  ErrorState,
  KpiCard,
  Loader,
  QuickActionButton,
  ScreenContainer,
  SectionHeader,
} from '@components/index';
import { colors } from '@theme/index';
import { Role } from '@constants/index';
import { useAppSelector } from '@store/hooks';
import type { BottomTabParamList, MainStackParamList } from '@navigation/types';
import { ActivityTimelineItem, PendingTaskCard } from '../components';
import { useGetDashboardOverviewQuery } from '../services/dashboard.api';
import type { KpiId, PendingTask } from '../types/dashboard.types';

type Props = BottomTabScreenProps<BottomTabParamList, 'HomeTab'>;

const KPI_META: Record<KpiId, { icon: LucideIcon; iconColor: string; bgClassName: string }> = {
  requirements: {
    icon: ClipboardList,
    iconColor: colors.primary[600],
    bgClassName: 'bg-primary-50',
  },
  pendingApprovals: { icon: Clock, iconColor: colors.warning[600], bgClassName: 'bg-warning-50' },
  activeVendors: { icon: Building2, iconColor: colors.success[600], bgClassName: 'bg-success-50' },
  payments: { icon: Wallet, iconColor: colors.primary[600], bgClassName: 'bg-primary-50' },
};

/**
 * Landing screen after login (the Home tab) — KPI tiles, quick actions,
 * the pending-approvals worklist, and a recent-activity feed. The
 * greeting/avatar/search/bell chrome above it is the fixed `AppHeader`
 * (via `ScreenContainer`'s `greeting` mode), not part of this screen's
 * own scroll content. Data comes from `useGetDashboardOverviewQuery`,
 * which is mock-backed for now (see `dashboard.api.ts`) but shaped like
 * the real response.
 */
export function DashboardScreen({ navigation }: Props) {
  const user = useAppSelector((state) => state.auth.user);
  const { data, isLoading, isFetching, isError, refetch } = useGetDashboardOverviewQuery();
  const [search, setSearch] = useState('');

  const parentNavigation = navigation.getParent<NativeStackNavigationProp<MainStackParamList>>();

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();
    if (!query) return data.pendingTasks;
    return data.pendingTasks.filter(
      (task) =>
        task.title.toLowerCase().includes(query) || task.subtitle.toLowerCase().includes(query),
    );
  }, [data, search]);

  const handleTaskPress = (task: PendingTask): void => {
    switch (task.type) {
      case 'requirement':
        navigation.navigate('RequirementsTab');
        break;
      case 'vendor':
        navigation.navigate('VendorsTab');
        break;
      case 'quotation':
        parentNavigation?.navigate('Quotations');
        break;
      case 'purchase-order':
        parentNavigation?.navigate('PurchaseOrders');
        break;
      case 'payment':
        parentNavigation?.navigate('Payments');
        break;
    }
  };

  const handleKpiPress = (id: KpiId): void => {
    switch (id) {
      case 'requirements':
      case 'pendingApprovals':
        navigation.navigate('RequirementsTab');
        break;
      case 'activeVendors':
        navigation.navigate('VendorsTab');
        break;
      case 'payments':
        parentNavigation?.navigate('Payments');
        break;
    }
  };

  const quickActions = [
    {
      label: 'Create Requirement',
      icon: FilePlus2,
      accentColor: colors.primary[600],
      accentBgClassName: 'bg-primary-50',
      onPress: () => navigation.navigate('RequirementsTab'),
    },
    {
      label: 'Add Vendor',
      icon: UserPlus,
      accentColor: colors.success[600],
      accentBgClassName: 'bg-success-50',
      onPress: () => navigation.navigate('VendorsTab'),
    },
    {
      label: 'Quotations',
      icon: FileSpreadsheet,
      accentColor: colors.primary[600],
      accentBgClassName: 'bg-primary-50',
      onPress: () => parentNavigation?.navigate('Quotations'),
    },
    {
      label: 'Purchase Orders',
      icon: ShoppingCart,
      accentColor: colors.success[600],
      accentBgClassName: 'bg-success-50',
      onPress: () => parentNavigation?.navigate('PurchaseOrders'),
    },
    // Director Dashboard — "Only users with Director permissions can
    // access this dashboard"; `dashboard:director` (Director1/Director2
    // only) is the real, server-side gate, this just decides the button.
    ...(user?.role === Role.Director1 || user?.role === Role.Director2
      ? [
          {
            label: 'Director Dashboard',
            icon: LayoutDashboard,
            accentColor: colors.primary[600],
            accentBgClassName: 'bg-primary-50',
            onPress: () => parentNavigation?.navigate('DirectorDashboard'),
          },
        ]
      : []),
    // Master-data management shortcuts — Super Admin only (not the broader
    // `departments:create`/`update` permission CEO also holds; this set is
    // specifically an admin-console shortcut, not a general RBAC gate).
    ...(user?.role === Role.SuperAdmin
      ? [
          {
            label: 'Add Department',
            icon: Building2,
            accentColor: colors.success[600],
            accentBgClassName: 'bg-success-50',
            onPress: () => parentNavigation?.navigate('CreateDepartment'),
          },
          {
            label: 'View Departments',
            icon: Building2,
            accentColor: colors.primary[600],
            accentBgClassName: 'bg-primary-50',
            onPress: () => parentNavigation?.navigate('DepartmentsList'),
          },
          {
            label: 'Add User',
            icon: UserRoundPlus,
            accentColor: colors.success[600],
            accentBgClassName: 'bg-success-50',
            onPress: () => parentNavigation?.navigate('CreateUser'),
          },
          {
            label: 'View Users',
            icon: Users,
            accentColor: colors.primary[600],
            accentBgClassName: 'bg-primary-50',
            onPress: () => parentNavigation?.navigate('UsersList'),
          },
        ]
      : []),
  ];

  const quickActionRows: (typeof quickActions)[] = [];
  for (let i = 0; i < quickActions.length; i += 4) {
    quickActionRows.push(quickActions.slice(i, i + 4));
  }

  if (!user) {
    return null;
  }

  if (isLoading) {
    return (
      <ScreenContainer greeting scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !data) {
    return (
      <ScreenContainer greeting scrollable={false}>
        <ErrorState
          title="Couldn't load your dashboard"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      greeting
      scrollable={false}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search requirements, vendors, tasks…"
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={refetch}
            tintColor={colors.primary[600]}
            colors={[colors.primary[600]]}
          />
        }
      >
        <View className="flex-row flex-wrap justify-between gap-y-md px-lg">
          {data.kpis.map((kpi) => (
            <KpiCard
              key={kpi.id}
              icon={KPI_META[kpi.id].icon}
              accentColor={KPI_META[kpi.id].iconColor}
              accentBgClassName={KPI_META[kpi.id].bgClassName}
              label={kpi.label}
              value={kpi.value}
              changeLabel={kpi.changeLabel}
              onPress={() => handleKpiPress(kpi.id)}
            />
          ))}
        </View>

        <View className="mt-xl px-lg">
          <SectionHeader title="Quick Actions" />
          {quickActionRows.map((row, rowIndex) => (
            <View
              key={row.map((action) => action.label).join('-')}
              className={['flex-row gap-x-sm', rowIndex === 0 ? 'mt-md' : 'mt-sm'].join(' ')}
            >
              {row.map((action) => (
                <QuickActionButton key={action.label} {...action} />
              ))}
            </View>
          ))}
        </View>

        <View className="mt-xl px-lg">
          <SectionHeader
            title="Pending Tasks"
            actionLabel="View All"
            onActionPress={() => navigation.navigate('RequirementsTab')}
          />
          <View className="mt-md">
            {filteredTasks.length === 0 ? (
              <EmptyState
                title="No matching tasks"
                description={search ? 'Try a different search term.' : 'You’re all caught up.'}
              />
            ) : (
              filteredTasks.map((task) => (
                <PendingTaskCard key={task.id} task={task} onPress={() => handleTaskPress(task)} />
              ))
            )}
          </View>
        </View>

        <View className="mt-xl px-lg">
          <SectionHeader title="Recent Activity" />
          <View className="mt-md">
            {data.recentActivity.map((activity, index) => (
              <ActivityTimelineItem
                key={activity.id}
                activity={activity}
                isLast={index === data.recentActivity.length - 1}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}
