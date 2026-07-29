import { RefreshControl, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, ClipboardList, Clock, FileSpreadsheet, XCircle, type LucideIcon } from 'lucide-react-native';
import { EmptyState, ErrorState, KpiCard, Loader, ScreenContainer, SectionHeader } from '@components/index';
import { colors } from '@theme/index';
import type { MainStackParamList } from '@navigation/types';
import { PendingRequirementCard } from '../components';
import { useGetDirectorDashboardSummaryQuery, useGetDirectorPendingRequirementsQuery } from '../services/dashboard.api';
import type { DirectorDashboardSummary } from '../types/dashboard.types';

type Props = NativeStackScreenProps<MainStackParamList, 'DirectorDashboard'>;

type SummaryCardId = keyof DirectorDashboardSummary;

const SUMMARY_CARD_META: Record<SummaryCardId, { icon: LucideIcon; iconColor: string; bgClassName: string; label: string }> = {
  pendingRequirements: {
    icon: ClipboardList,
    iconColor: colors.primary[600],
    bgClassName: 'bg-primary-50',
    label: 'Pending Requirements',
  },
  pendingQuotations: {
    icon: FileSpreadsheet,
    iconColor: colors.warning[600],
    bgClassName: 'bg-warning-50',
    label: 'Pending Quotations',
  },
  waitingForDirectorDecision: {
    icon: Clock,
    iconColor: colors.warning[600],
    bgClassName: 'bg-warning-50',
    label: 'Waiting for Decision',
  },
  approvedToday: {
    icon: CheckCircle2,
    iconColor: colors.success[600],
    bgClassName: 'bg-success-50',
    label: 'Approved Today',
  },
  rejectedToday: {
    icon: XCircle,
    iconColor: colors.danger[600],
    bgClassName: 'bg-danger-50',
    label: 'Rejected Today',
  },
};

const SUMMARY_CARD_ORDER: SummaryCardId[] = [
  'pendingRequirements',
  'pendingQuotations',
  'waitingForDirectorDecision',
  'approvedToday',
  'rejectedToday',
];

/**
 * Director Dashboard — "Only users with Director permissions can access
 * this dashboard" (enforced server-side by `dashboard:director` on both
 * endpoints below; only reachable here via the Home screen's Director-only
 * quick action). Five counters plus the Pending Requirements queue; every
 * actual decision (Select/Finalize) happens on the existing
 * `QuotationDetailsScreen`, reached through `DirectorRequirementReview` —
 * this screen never duplicates that logic, only aggregates on top of it.
 */
export function DirectorDashboardScreen({ navigation }: Props) {
  const {
    data: summary,
    isFetching: isSummaryFetching,
    isError: isSummaryError,
    refetch: refetchSummary,
  } = useGetDirectorDashboardSummaryQuery(undefined, { refetchOnMountOrArgChange: true });
  const {
    data: pendingRequirements,
    isFetching: isPendingFetching,
    isError: isPendingError,
    refetch: refetchPending,
  } = useGetDirectorPendingRequirementsQuery(
    { page: 1, limit: 20 },
    // RTK Query's default `refetchOnMountOrArgChange: false` means
    // navigating away and back to this screen re-subscribes to the
    // existing cache entry instead of refetching — reproduced on-device:
    // a quotation submitted to the Director while this screen wasn't
    // mounted never showed up on return without a manual pull-to-refresh.
    // This dashboard's whole point is "what needs the Director's
    // attention right now," so a mount without a fresh fetch is wrong far
    // more often than the extra request is wasteful.
    { refetchOnMountOrArgChange: true },
  );

  const isLoading = (isSummaryFetching && !summary) || (isPendingFetching && !pendingRequirements);
  const isError = isSummaryError || isPendingError;
  const isRefreshing = (isSummaryFetching && !!summary) || (isPendingFetching && !!pendingRequirements);

  const handleRefresh = () => {
    void refetchSummary();
    void refetchPending();
  };

  if (isLoading) {
    return (
      <ScreenContainer title="Director Dashboard" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !summary || !pendingRequirements) {
    return (
      <ScreenContainer title="Director Dashboard" showBack scrollable={false}>
        <ErrorState title="Couldn't load the Director Dashboard" onRetry={handleRefresh} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Director Dashboard" showBack scrollable={false}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary[600]}
            colors={[colors.primary[600]]}
          />
        }
      >
        <View className="flex-row flex-wrap justify-between gap-y-md px-lg">
          {SUMMARY_CARD_ORDER.map((id) => (
            <KpiCard
              key={id}
              icon={SUMMARY_CARD_META[id].icon}
              accentColor={SUMMARY_CARD_META[id].iconColor}
              accentBgClassName={SUMMARY_CARD_META[id].bgClassName}
              label={SUMMARY_CARD_META[id].label}
              value={summary[id]}
            />
          ))}
        </View>

        <View className="mt-xl px-lg">
          <SectionHeader title={`Pending Requirements (${pendingRequirements.meta.totalItems})`} />
          <View className="mt-md">
            {pendingRequirements.items.length === 0 ? (
              <EmptyState title="Nothing pending" description="Every requirement has been finalized." />
            ) : (
              pendingRequirements.items.map((requirement) => (
                <PendingRequirementCard
                  key={requirement.id}
                  requirement={requirement}
                  onPress={() =>
                    navigation.navigate('DirectorRequirementReview', { requirementId: requirement.id })
                  }
                />
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}
