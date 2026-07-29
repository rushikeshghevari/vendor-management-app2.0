import { useState } from 'react';
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Building2,
  CheckCircle2,
  Clock,
  ClipboardList,
  FileCheck,
  FilePlus2,
  FileSpreadsheet,
  FileX,
  LayoutDashboard,
  Link,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserRoundPlus,
  Users,
  XCircle,
} from 'lucide-react-native';
import {
  Badge,
  Card,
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
import {
  useGetAccountsDashboardSummaryQuery,
  useGetApprovedQuotationsQuery,
  useGetDepartmentDashboardSummaryQuery,
  useGetRecentActivitiesQuery,
} from '../services/dashboard.api';
import { formatDate } from '../../../utils/format';

type Props = BottomTabScreenProps<BottomTabParamList, 'HomeTab'>;

export function DashboardScreen({ navigation }: Props) {
  const user = useAppSelector((state) => state.auth.user);
  const parentNavigation = navigation.getParent<NativeStackNavigationProp<MainStackParamList>>();
  const [search, setSearch] = useState('');

  const isAccounts = user?.role === Role.AccountsDepartment;
  const isDirector = user?.role === Role.Director1 || user?.role === Role.Director2;

  const {
    data: deptSummary,
    isLoading: isDeptLoading,
    isFetching: isDeptFetching,
    refetch: refetchDept,
  } = useGetDepartmentDashboardSummaryQuery(undefined, { skip: isAccounts });

  const {
    data: accountsSummary,
    isLoading: isAccountsLoading,
    isFetching: isAccountsFetching,
    refetch: refetchAccounts,
  } = useGetAccountsDashboardSummaryQuery(undefined, { skip: !isAccounts });

  const {
    data: approvedQuotations = [],
    isLoading: isApprLoading,
    refetch: refetchApproved,
  } = useGetApprovedQuotationsQuery();

  const {
    data: recentActivities = [],
    isLoading: isActLoading,
    refetch: refetchActivities,
  } = useGetRecentActivitiesQuery();

  const isLoading = isDeptLoading || isAccountsLoading || isApprLoading || isActLoading;
  const isFetching = isDeptFetching || isAccountsFetching;

  const handleRefetch = () => {
    if (!isAccounts && refetchDept) {
      void refetchDept();
    }
    if (isAccounts && refetchAccounts) {
      void refetchAccounts();
    }
    void refetchApproved();
    void refetchActivities();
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
      label: 'Vendors',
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
    ...(isDirector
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

  if (!user) return null;

  if (isLoading) {
    return (
      <ScreenContainer greeting scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  const filteredApprovedQuotations = approvedQuotations.filter((q) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      q.quotationNumber.toLowerCase().includes(s) ||
      q.requirementName.toLowerCase().includes(s) ||
      q.selectedVendorName.toLowerCase().includes(s)
    );
  });

  return (
    <ScreenContainer
      greeting
      scrollable={false}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search requirements, vendors, quotations…"
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={handleRefetch}
            tintColor={colors.primary[600]}
            colors={[colors.primary[600]]}
          />
        }
      >
        {/* KPI Cards — Department User View */}
        {!isAccounts && deptSummary && (
          <View className="flex-row flex-wrap justify-between gap-y-md px-lg">
            <KpiCard
              icon={ClipboardList}
              accentColor={colors.primary[600]}
              accentBgClassName="bg-primary-50"
              label="Total Requirements"
              value={deptSummary.totalRequirements}
              onPress={() => navigation.navigate('RequirementsTab')}
            />
            <KpiCard
              icon={Clock}
              accentColor={colors.neutral[500]}
              accentBgClassName="bg-neutral-100"
              label="Draft Requirements"
              value={deptSummary.draftRequirements}
              onPress={() => navigation.navigate('RequirementsTab')}
            />
            <KpiCard
              icon={FileCheck}
              accentColor={colors.warning[600]}
              accentBgClassName="bg-warning-50"
              label="Submitted Requirements"
              value={deptSummary.submittedRequirements}
              onPress={() => navigation.navigate('RequirementsTab')}
            />
            <KpiCard
              icon={CheckCircle2}
              accentColor={colors.success[600]}
              accentBgClassName="bg-success-50"
              label="Approved Quotations"
              value={deptSummary.approvedQuotations}
              onPress={() => parentNavigation?.navigate('Quotations')}
            />
            <KpiCard
              icon={FileX}
              accentColor={colors.danger[600]}
              accentBgClassName="bg-danger-50"
              label="Rejected Quotations"
              value={deptSummary.rejectedQuotations}
              onPress={() => parentNavigation?.navigate('Quotations')}
            />
            <KpiCard
              icon={Clock}
              accentColor={colors.warning[600]}
              accentBgClassName="bg-warning-50"
              label="Pending Director"
              value={deptSummary.pendingDirectorApproval}
              onPress={() => parentNavigation?.navigate('Quotations')}
            />
            <KpiCard
              icon={UserPlus}
              accentColor={colors.warning[600]}
              accentBgClassName="bg-warning-50"
              label="Vendor Onboarding Pending"
              value={deptSummary.vendorRegistrationPending}
              onPress={() => navigation.navigate('VendorsTab')}
            />
            <KpiCard
              icon={UserCheck}
              accentColor={colors.success[600]}
              accentBgClassName="bg-success-50"
              label="Vendor Onboarding Done"
              value={deptSummary.vendorRegistrationCompleted}
              onPress={() => navigation.navigate('VendorsTab')}
            />
          </View>
        )}

        {/* KPI Cards — Accounts View */}
        {isAccounts && accountsSummary && (
          <View className="flex-row flex-wrap justify-between gap-y-md px-lg">
            <KpiCard
              icon={Clock}
              accentColor={colors.warning[600]}
              accentBgClassName="bg-warning-50"
              label="Pending Verification"
              value={accountsSummary.pendingVendorVerification}
              onPress={() => navigation.navigate('VendorsTab')}
            />
            <KpiCard
              icon={UserPlus}
              accentColor={colors.info[600]}
              accentBgClassName="bg-info-50"
              label="Update Requests"
              value={accountsSummary.vendorUpdateRequests}
              onPress={() => navigation.navigate('VendorsTab')}
            />
            <KpiCard
              icon={ShieldCheck}
              accentColor={colors.success[600]}
              accentBgClassName="bg-success-50"
              label="Active Vendors"
              value={accountsSummary.activeVendors}
              onPress={() => navigation.navigate('VendorsTab')}
            />
            <KpiCard
              icon={XCircle}
              accentColor={colors.danger[600]}
              accentBgClassName="bg-danger-50"
              label="Rejected Vendors"
              value={accountsSummary.rejectedVendors}
              onPress={() => navigation.navigate('VendorsTab')}
            />
          </View>
        )}

        {/* Quick Actions */}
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

        {/* Approved Quotations Section for Department User */}
        {!isAccounts && (
          <View className="mt-xl px-lg">
            <SectionHeader
              title="Approved Quotations"
              subtitle="Quotations finalized by Directors ready for vendor onboarding"
            />
            <View className="mt-md">
              {filteredApprovedQuotations.length === 0 ? (
                <EmptyState
                  title="No Approved Quotations"
                  description="When a Director finalizes a quotation, it will appear here for 1-tap vendor verification & link generation."
                />
              ) : (
                filteredApprovedQuotations.map((item, index) => (
                  <Card
                    key={`appr-${item.id}-${index}`}
                    className="mb-md p-md bg-white border border-neutral-200 rounded-lg shadow-sm"
                  >
                    <View className="flex-row items-center justify-between mb-xs">
                      <Text className="text-body-sm font-semibold text-primary-700">
                        {item.quotationNumber}
                      </Text>
                      <Badge
                        variant={item.approvalStatus === 'FINALIZED' ? 'success' : 'info'}
                        size="sm"
                      >
                        {item.approvalStatus}
                      </Badge>
                    </View>

                    <Text className="text-title-sm font-bold text-neutral-900 mb-2 font-inter-heading">
                      {item.requirementName}
                    </Text>

                    <View className="bg-neutral-50 p-sm rounded-md mb-md border border-neutral-100">
                      <View className="flex-row justify-between mb-1">
                        <Text className="text-caption text-neutral-500 font-inter">Selected Vendor</Text>
                        <Text className="text-caption font-semibold text-neutral-800 font-inter">
                          {item.selectedVendorName}
                        </Text>
                      </View>

                      <View className="flex-row justify-between mb-1">
                        <Text className="text-caption text-neutral-500 font-inter">Vendor Status</Text>
                        <Badge
                          variant={
                            item.currentVendorStatus === 'ACTIVE'
                              ? 'success'
                              : item.currentVendorStatus === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                          }
                          size="sm"
                        >
                          {item.currentVendorStatus}
                        </Badge>
                      </View>

                      {item.approvalDate && (
                        <View className="flex-row justify-between">
                          <Text className="text-caption text-neutral-500 font-inter">Approved Date</Text>
                          <Text className="text-caption text-neutral-600 font-inter">
                            {formatDate(item.approvalDate)}
                          </Text>
                        </View>
                      )}
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() =>
                        parentNavigation?.navigate('QuotationDetails', { quotationId: item.id })
                      }
                      className="bg-primary-600 flex-row items-center justify-center py-2 px-md rounded-md"
                    >
                      <Link size={16} color="#FFFFFF" />
                      <Text className="text-body-sm font-semibold text-white ml-2 font-inter">
                        Open Quotation & Verification
                      </Text>
                    </TouchableOpacity>
                  </Card>
                ))
              )}
            </View>
          </View>
        )}

        {/* Live Recent Activity Stream */}
        <View className="mt-xl px-lg">
          <SectionHeader title="Recent Activity" subtitle="Live ERP audit log stream" />
          <View className="mt-md">
            {recentActivities.length === 0 ? (
              <EmptyState title="No recent activity" description="Audit log events will show up here." />
            ) : (
              recentActivities.map((act, index) => (
                <Card key={`act-${act.id}-${index}`} className="mb-sm p-sm bg-white border border-neutral-100 rounded-md">
                  <View className="flex-row justify-between items-center mb-1">
                    <Text className="text-body-sm font-bold text-neutral-900 font-inter">
                      {act.title}
                    </Text>
                    <Text className="text-caption text-neutral-400 font-inter">
                      {formatDate(act.createdAt)}
                    </Text>
                  </View>
                  <Text className="text-caption text-neutral-600 font-inter">{act.description}</Text>
                </Card>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}
