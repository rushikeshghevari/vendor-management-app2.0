import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Wallet } from 'lucide-react-native';
import { EmptyState, ErrorState, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { MainStackParamList } from '@navigation/types';
import { PaymentCard } from '../components';
import { useGetPaymentsQuery } from '../services/payments.api';
import type { PaymentStatus, PaymentSummary } from '../types/payments.types';

type Props = NativeStackScreenProps<MainStackParamList, 'Payments'>;

const PAGE_SIZE = 20;

const STATUS_FILTERS: { label: string; value: PaymentStatus | undefined }[] = [
  { label: 'All', value: undefined },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Completed', value: 'COMPLETED' },
];

/** Company-wide payment feed — every role with `payments:read` sees the same list; only Payment Department (`payments:release`) can act on one from its own details screen. */
export function PaymentsScreen({ navigation }: Props) {
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PaymentSummary[]>([]);

  const [prevStatusFilter, setPrevStatusFilter] = useState(statusFilter);
  if (statusFilter !== prevStatusFilter) {
    setPrevStatusFilter(statusFilter);
    setPage(1);
  }

  const { data, isFetching, isError, refetch } = useGetPaymentsQuery({ page, limit: PAGE_SIZE, status: statusFilter });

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

  const isInitialLoading = isFetching && items.length === 0 && !isError;

  if (isInitialLoading) {
    return (
      <ScreenContainer title="Payments" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Payments" showBack scrollable={false}>
        <ErrorState title="Couldn't load payments" description="Check your connection and try again." onRetry={refetch} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Payments" showBack scrollable={false}>
      {data?.counts ? (
        <View className="flex-row flex-wrap gap-sm px-lg pt-md">
          {([
            ['Total', data.counts.total],
            ['Pending', data.counts.pending],
            ['Completed', data.counts.completed],
          ] as const).map(([label, value]) => (
            <View key={label} className="rounded-md bg-neutral-100 px-sm py-[6px]">
              <Text className="text-[10px] font-medium uppercase text-neutral-500">{label}</Text>
              <Text className="text-sm font-bold text-neutral-900">{value}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View className="px-lg pb-sm pt-md">
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={STATUS_FILTERS}
          keyExtractor={(filter) => filter.label}
          renderItem={({ item: filter }) => {
            const isActive = filter.value === statusFilter;
            return (
              <View className={['mr-xs rounded-full px-sm py-[6px]', isActive ? 'bg-primary-600' : 'bg-neutral-100'].join(' ')}>
                <Text
                  onPress={() => setStatusFilter(filter.value)}
                  className={['text-xs font-medium', isActive ? 'text-white' : 'text-neutral-600'].join(' ')}
                >
                  {filter.label}
                </Text>
              </View>
            );
          }}
        />
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <PaymentCard payment={item} onPress={() => navigation.navigate('PaymentDetails', { paymentId: item.id })} />
        )}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 }}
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
            icon={<Wallet size={40} color={colors.neutral[300]} />}
            title="No payments yet"
            description="Payments are recorded from a verified invoice's own details screen."
          />
        }
        ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
      />
    </ScreenContainer>
  );
}
