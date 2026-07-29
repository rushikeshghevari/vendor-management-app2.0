import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ClipboardList, Plus } from 'lucide-react-native';
import { EmptyState, ErrorState, Fab, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { BottomTabParamList, MainStackParamList } from '@navigation/types';
import { RequirementCard } from '../components';
import { useGetRequirementsQuery } from '../services/requirements.api';
import type { RequirementStatus, RequirementSummary } from '../types/requirements.types';

type Props = BottomTabScreenProps<BottomTabParamList, 'RequirementsTab'>;

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

const STATUS_FILTERS: { label: string; value: RequirementStatus | undefined }[] = [
  { label: 'All', value: undefined },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Pending HOD', value: 'PENDING_HOD_APPROVAL' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Returned', value: 'HOD_REJECTED' },
];

/**
 * Requirements directory (the "Requirements" bottom tab) — search + status
 * filter + infinite scroll, same server-side-shaped pagination pattern as
 * `DepartmentsListScreen`/`UsersListScreen`. Real data — `requirements.api.ts`
 * dropped its mock `queryFn` once `backend/src/modules/requirements` grew
 * a real create/submit/approve workflow to back it.
 */
export function RequirementsScreen({ navigation }: Props) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RequirementStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<RequirementSummary[]>([]);

  const parentNavigation = navigation.getParent<NativeStackNavigationProp<MainStackParamList>>();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const filterKey = `${debouncedSearch}|${statusFilter ?? ''}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const { data, isFetching, isError, refetch } = useGetRequirementsQuery({
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    status: statusFilter,
  });

  useEffect(() => {
    if (!data) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems((prev) => (page === 1 ? data.items : [...prev, ...data.items]));
  }, [data, page]);

  const handleRefresh = useCallback(() => {
    if (page !== 1) {
      setPage(1);
    } else {
      void refetch();
    }
  }, [page, refetch]);

  const handleLoadMore = useCallback(() => {
    if (!isFetching && data?.meta.hasNextPage) {
      setPage((prev) => prev + 1);
    }
  }, [isFetching, data]);

  const handleCreateRequirement = useCallback(() => {
    parentNavigation?.navigate('CreateRequirement');
  }, [parentNavigation]);

  const handleOpenRequirement = useCallback(
    (requirement: RequirementSummary) => {
      parentNavigation?.navigate('RequirementDetails', { requirementId: requirement.id });
    },
    [parentNavigation],
  );

  const hasFilters = Boolean(debouncedSearch) || statusFilter !== undefined;
  const isInitialLoading = isFetching && items.length === 0 && !isError;

  if (isInitialLoading) {
    return (
      <ScreenContainer title="Requirements" scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Requirements" scrollable={false}>
        <ErrorState
          title="Couldn't load requirements"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      title="Requirements"
      scrollable={false}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search by title or requirement number…"
    >
      <View className="px-lg pb-sm pt-md">
        <View className="flex-row flex-wrap gap-xs">
          {STATUS_FILTERS.map((filter) => {
            const isActive = filter.value === statusFilter;
            return (
              <Pressable
                key={filter.label}
                onPress={() => setStatusFilter(filter.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                className={[
                  'rounded-full px-sm py-[6px]',
                  isActive ? 'bg-primary-600' : 'bg-neutral-100',
                ].join(' ')}
              >
                <Text
                  className={[
                    'text-xs font-medium',
                    isActive ? 'text-white' : 'text-neutral-600',
                  ].join(' ')}
                >
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="flex-1">
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <RequirementCard requirement={item} onPress={() => handleOpenRequirement(item)} />
          )}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 96, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isFetching && page === 1 && items.length > 0}
              onRefresh={handleRefresh}
              tintColor={colors.primary[600]}
              colors={[colors.primary[600]]}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyState
              icon={<ClipboardList size={40} color={colors.neutral[300]} />}
              title="No requirements found"
              description={
                hasFilters
                  ? 'Try a different search or filter.'
                  : 'Create your first requirement to get started.'
              }
              actionLabel={!hasFilters ? 'Create Requirement' : undefined}
              onAction={!hasFilters ? handleCreateRequirement : undefined}
            />
          }
          ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
        />

        <Fab
          icon={Plus}
          accessibilityLabel="Create Requirement"
          onPress={handleCreateRequirement}
        />
      </View>
    </ScreenContainer>
  );
}
