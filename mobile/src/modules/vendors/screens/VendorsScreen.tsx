import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Building2, Plus } from 'lucide-react-native';
import { EmptyState, ErrorState, Fab, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { BottomTabParamList, MainStackParamList } from '@navigation/types';
import { VendorCard } from '../components';
import { useGetVendorsQuery } from '../services/vendors.api';
import type { VendorStatus, VendorSummary } from '../types/vendors.types';

type Props = BottomTabScreenProps<BottomTabParamList, 'VendorsTab'>;

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

const STATUS_FILTERS: { label: string; value: VendorStatus | undefined }[] = [
  { label: 'All', value: undefined },
  { label: 'Submitted', value: 'ONBOARDING_SUBMITTED' },
  { label: 'Pending', value: 'ONBOARDING_PENDING' },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Blacklisted', value: 'BLOCKED' },
];

/** Vendor directory (the "Vendors" bottom tab) — search + status filter + infinite scroll, same pattern as `RequirementsScreen`. Real data — replaces the earlier `PlaceholderScreen` now that `backend/src/modules/vendors` has real routes. */
export function VendorsScreen({ navigation }: Props) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<VendorStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<VendorSummary[]>([]);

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

  const { data, isFetching, isError, refetch } = useGetVendorsQuery({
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

  const handleCreateVendor = useCallback(() => {
    parentNavigation?.navigate('CreateVendor');
  }, [parentNavigation]);

  const handleOpenVendor = useCallback(
    (vendor: VendorSummary) => {
      parentNavigation?.navigate('VendorDetails', { vendorId: vendor.id });
    },
    [parentNavigation],
  );

  const hasFilters = Boolean(debouncedSearch) || statusFilter !== undefined;
  const isInitialLoading = isFetching && items.length === 0 && !isError;

  if (isInitialLoading) {
    return (
      <ScreenContainer title="Vendors" scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Vendors" scrollable={false}>
        <ErrorState title="Couldn't load vendors" description="Check your connection and try again." onRetry={refetch} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      title="Vendors"
      scrollable={false}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search by company name or vendor code…"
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
                className={['rounded-full px-sm py-[6px]', isActive ? 'bg-primary-600' : 'bg-neutral-100'].join(' ')}
              >
                <Text className={['text-xs font-medium', isActive ? 'text-white' : 'text-neutral-600'].join(' ')}>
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
          renderItem={({ item }) => <VendorCard vendor={item} onPress={() => handleOpenVendor(item)} />}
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
              icon={<Building2 size={40} color={colors.neutral[300]} />}
              title="No vendors found"
              description={hasFilters ? 'Try a different search or filter.' : 'Onboard your first vendor to get started.'}
              actionLabel={!hasFilters ? 'Add Vendor' : undefined}
              onAction={!hasFilters ? handleCreateVendor : undefined}
            />
          }
          ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
        />

        <Fab icon={Plus} accessibilityLabel="Add Vendor" onPress={handleCreateVendor} />
      </View>
    </ScreenContainer>
  );
}
