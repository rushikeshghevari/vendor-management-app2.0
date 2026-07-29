import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronDown, Users as UsersIcon } from 'lucide-react-native';
import { Button, EmptyState, ErrorState, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { MainStackParamList } from '@navigation/types';
import { useGetDepartmentsQuery } from '@modules/departments';
import { FilterPickerModal, UserCard, type FilterOption } from '../components';
import { useUserPermissions } from '../hooks';
import { useGetRoleOptionsQuery, useGetUsersQuery } from '../services/users.api';
import type { ManagedUser, UserStatus } from '../types/users.types';

type Props = NativeStackScreenProps<MainStackParamList, 'UsersList'>;

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

const STATUS_FILTERS: { label: string; value: UserStatus | undefined }[] = [
  { label: 'All', value: undefined },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Inactive', value: 'INACTIVE' },
  { label: 'Archived', value: 'ARCHIVED' },
];

/**
 * Users directory — search + status/department/role filters + infinite
 * scroll, all server-side. Pagination is owned here the same way
 * `DepartmentsListScreen` owns it: each `page` is its own RTK Query cache
 * entry, accumulated into `items`, reset to page 1 on any filter change.
 */
export function UsersListScreen({ navigation }: Props) {
  const { canCreate } = useUserPermissions();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | undefined>(undefined);
  const [departmentFilter, setDepartmentFilter] = useState<string | undefined>(undefined);
  const [roleFilter, setRoleFilter] = useState<string | undefined>(undefined);
  const [isDepartmentPickerOpen, setIsDepartmentPickerOpen] = useState(false);
  const [isRolePickerOpen, setIsRolePickerOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ManagedUser[]>([]);

  const { data: departmentsData } = useGetDepartmentsQuery({ limit: 100 });
  const { data: roleOptions } = useGetRoleOptionsQuery();

  const departmentOptions: FilterOption[] = useMemo(
    () => [
      { label: 'All Departments', value: undefined },
      ...(departmentsData?.items.map((d) => ({ label: d.name, value: d.id })) ?? []),
    ],
    [departmentsData],
  );
  const roleFilterOptions: FilterOption[] = useMemo(
    () => [
      { label: 'All Roles', value: undefined },
      ...(roleOptions?.map((r) => ({ label: r.name, value: r.id })) ?? []),
    ],
    [roleOptions],
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const filterKey = `${debouncedSearch}|${statusFilter ?? ''}|${departmentFilter ?? ''}|${roleFilter ?? ''}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const { data, isFetching, isError, refetch } = useGetUsersQuery({
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    status: statusFilter,
    department: departmentFilter,
    role: roleFilter,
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

  const hasFilters =
    Boolean(debouncedSearch) ||
    Boolean(statusFilter) ||
    Boolean(departmentFilter) ||
    Boolean(roleFilter);
  const isInitialLoading = isFetching && items.length === 0 && !isError;
  const selectedDepartmentLabel =
    departmentOptions.find((o) => o.value === departmentFilter)?.label ?? 'Department';
  const selectedRoleLabel = roleFilterOptions.find((o) => o.value === roleFilter)?.label ?? 'Role';

  if (isInitialLoading) {
    return (
      <ScreenContainer title="Users" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Users" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load users"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      title="Users"
      showBack
      scrollable={false}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search by name, ID or email…"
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

        <View className="mt-sm flex-row items-center justify-between">
          <View className="flex-1 flex-row gap-x-xs">
            <Pressable
              onPress={() => setIsDepartmentPickerOpen(true)}
              accessibilityRole="button"
              className={[
                'flex-row items-center rounded-md border px-sm py-[6px]',
                departmentFilter
                  ? 'border-primary-600 bg-primary-50'
                  : 'border-neutral-200 bg-white',
              ].join(' ')}
            >
              <Text
                className={[
                  'mr-[2px] text-xs font-medium',
                  departmentFilter ? 'text-primary-700' : 'text-neutral-600',
                ].join(' ')}
                numberOfLines={1}
              >
                {selectedDepartmentLabel}
              </Text>
              <ChevronDown
                size={13}
                color={departmentFilter ? colors.primary[600] : colors.neutral[400]}
              />
            </Pressable>

            <Pressable
              onPress={() => setIsRolePickerOpen(true)}
              accessibilityRole="button"
              className={[
                'flex-row items-center rounded-md border px-sm py-[6px]',
                roleFilter ? 'border-primary-600 bg-primary-50' : 'border-neutral-200 bg-white',
              ].join(' ')}
            >
              <Text
                className={[
                  'mr-[2px] text-xs font-medium',
                  roleFilter ? 'text-primary-700' : 'text-neutral-600',
                ].join(' ')}
                numberOfLines={1}
              >
                {selectedRoleLabel}
              </Text>
              <ChevronDown
                size={13}
                color={roleFilter ? colors.primary[600] : colors.neutral[400]}
              />
            </Pressable>
          </View>

          {canCreate ? (
            <Button label="Add" size="sm" onPress={() => navigation.navigate('CreateUser')} />
          ) : null}
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <UserCard
            user={item}
            onPress={() => navigation.navigate('UserDetails', { userId: item.id })}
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
            icon={<UsersIcon size={40} color={colors.neutral[300]} />}
            title="No users found"
            description={
              hasFilters
                ? 'Try a different search or filter.'
                : 'Create your first user to get started.'
            }
            actionLabel={canCreate && !hasFilters ? 'Add User' : undefined}
            onAction={
              canCreate && !hasFilters ? () => navigation.navigate('CreateUser') : undefined
            }
          />
        }
        ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
      />

      <FilterPickerModal
        visible={isDepartmentPickerOpen}
        title="Filter by Department"
        options={departmentOptions}
        selectedValue={departmentFilter}
        onSelect={setDepartmentFilter}
        onClose={() => setIsDepartmentPickerOpen(false)}
      />
      <FilterPickerModal
        visible={isRolePickerOpen}
        title="Filter by Role"
        options={roleFilterOptions}
        selectedValue={roleFilter}
        onSelect={setRoleFilter}
        onClose={() => setIsRolePickerOpen(false)}
      />
    </ScreenContainer>
  );
}
