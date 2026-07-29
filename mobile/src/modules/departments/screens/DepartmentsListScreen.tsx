import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Building2 } from 'lucide-react-native';
import { Button, EmptyState, ErrorState, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { MainStackParamList } from '@navigation/types';
import { DepartmentCard } from '../components';
import { useDepartmentPermissions } from '../hooks';
import { useGetDepartmentsQuery } from '../services/departments.api';
import type { Department, DepartmentStatus } from '../types/departments.types';

type Props = NativeStackScreenProps<MainStackParamList, 'DepartmentsList'>;

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

const STATUS_FILTERS: { label: string; value: DepartmentStatus | undefined }[] = [
  { label: 'All', value: undefined },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Inactive', value: 'INACTIVE' },
  { label: 'Archived', value: 'ARCHIVED' },
];

/**
 * Departments directory — search + status filter + infinite scroll, all
 * server-side (this is the app's first real paginated list, so pagination
 * is owned here rather than in `departmentsApi` itself: each `page` is
 * its own RTK Query cache entry, and this screen accumulates them into
 * `items`, resetting back to page 1 whenever the search/filter changes).
 */
export function DepartmentsListScreen({ navigation }: Props) {
  const { canCreate, canEdit } = useDepartmentPermissions();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DepartmentStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Department[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset back to page 1 whenever the search/filter changes — adjusted
  // directly during render (React's documented pattern for "state that
  // depends on a prop/state change") instead of an Effect, so this
  // doesn't cost an extra commit-then-Effect round trip.
  const filterKey = `${debouncedSearch}|${statusFilter ?? ''}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const { data, isFetching, isError, refetch } = useGetDepartmentsQuery({
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    status: statusFilter,
  });

  useEffect(() => {
    if (!data) return;
    // Genuinely syncing local accumulator state with an external system's
    // async result (the RTK Query cache) as each page arrives — not a
    // render-derivable value, so this one *is* the right place for it.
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

  const hasFilters = Boolean(debouncedSearch) || statusFilter !== undefined;
  const isInitialLoading = isFetching && items.length === 0 && !isError;

  if (isInitialLoading) {
    return (
      <ScreenContainer title="Departments" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Departments" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load departments"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      title="Departments"
      showBack
      scrollable={false}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search by name or code…"
    >
      <View className="flex-row items-center justify-between px-lg pb-sm pt-md">
        <View className="flex-1 flex-row flex-wrap gap-xs">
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
        {canCreate ? (
          <Button label="Add" size="sm" onPress={() => navigation.navigate('CreateDepartment')} />
        ) : null}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <DepartmentCard
            department={item}
            onPress={() => navigation.navigate('DepartmentDetails', { departmentId: item.id })}
            onEdit={
              canEdit
                ? () => navigation.navigate('EditDepartment', { departmentId: item.id })
                : undefined
            }
          />
        )}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, flexGrow: 1 }}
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
            title="No departments found"
            description={
              hasFilters
                ? 'Try a different search or filter.'
                : 'Create your first department to get started.'
            }
            actionLabel={canCreate && !hasFilters ? 'Add Department' : undefined}
            onAction={
              canCreate && !hasFilters ? () => navigation.navigate('CreateDepartment') : undefined
            }
          />
        }
        ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
      />
    </ScreenContainer>
  );
}
