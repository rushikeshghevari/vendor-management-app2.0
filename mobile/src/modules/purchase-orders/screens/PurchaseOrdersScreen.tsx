import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ShoppingCart } from 'lucide-react-native';
import { Button, EmptyState, ErrorState, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { PurchaseOrderCard } from '../components';
import { useGetPurchaseOrdersQuery } from '../services/purchase-orders.api';
import type { PurchaseOrderStatus, PurchaseOrderSummary } from '../types/purchase-orders.types';

type Props = NativeStackScreenProps<MainStackParamList, 'PurchaseOrders'>;

const PAGE_SIZE = 20;

const STATUS_FILTERS: { label: string; value: PurchaseOrderStatus | undefined }[] = [
  { label: 'All', value: undefined },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Submitted', value: 'SUBMITTED' },
  { label: 'Sent', value: 'SENT_TO_VENDOR' },
  { label: 'Accepted', value: 'VENDOR_ACCEPTED' },
  { label: 'Rejected', value: 'VENDOR_REJECTED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

/**
 * Shared Purchase Order feed for every role — Department User creates/
 * submits/sends/cancels from `PurchaseOrderDetails`; every other role sees
 * exactly the same list, read-only ("Others: View Only", enforced
 * server-side by `purchase-orders:*` permissions, not by this screen).
 * "Dashboard Counts" (Total/Draft/Submitted/Sent/Accepted/Rejected/
 * Cancelled) come straight off the list endpoint's own `counts`, always
 * matching the current filter's underlying data set.
 */
export function PurchaseOrdersScreen({ navigation }: Props) {
  const permissions = useAppSelector((state) => state.auth.user?.permissions) ?? [];
  const canViewGrns = permissions.includes('grn:read');
  const canViewInvoices = permissions.includes('invoices:read');
  const canViewPayments = permissions.includes('payments:read');
  const [statusFilter, setStatusFilter] = useState<PurchaseOrderStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PurchaseOrderSummary[]>([]);

  const [prevStatusFilter, setPrevStatusFilter] = useState(statusFilter);
  if (statusFilter !== prevStatusFilter) {
    setPrevStatusFilter(statusFilter);
    setPage(1);
  }

  const { data, isFetching, isError, refetch } = useGetPurchaseOrdersQuery({
    page,
    limit: PAGE_SIZE,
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

  const isInitialLoading = isFetching && items.length === 0 && !isError;

  if (isInitialLoading) {
    return (
      <ScreenContainer title="Purchase Orders" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Purchase Orders" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load purchase orders"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Purchase Orders" showBack scrollable={false}>
      {data?.counts ? (
        <View className="flex-row flex-wrap gap-sm px-lg pt-md">
          {([
            ['Total', data.counts.total],
            ['Draft', data.counts.draft],
            ['Submitted', data.counts.submitted],
            ['Sent', data.counts.sentToVendor],
            ['Accepted', data.counts.vendorAccepted],
            ['Rejected', data.counts.vendorRejected],
            ['Cancelled', data.counts.cancelled],
          ] as const).map(([label, value]) => (
            <View key={label} className="rounded-md bg-neutral-100 px-sm py-[6px]">
              <Text className="text-[10px] font-medium uppercase text-neutral-500">{label}</Text>
              <Text className="text-sm font-bold text-neutral-900">{value}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {canViewGrns || canViewInvoices || canViewPayments ? (
        <View className="flex-row gap-x-sm px-lg pt-sm">
          {canViewGrns ? (
            <View className="flex-1">
              <Button label="View GRNs" variant="outline" onPress={() => navigation.navigate('GrnList')} fullWidth />
            </View>
          ) : null}
          {canViewInvoices ? (
            <View className="flex-1">
              <Button label="View Invoices" variant="outline" onPress={() => navigation.navigate('InvoiceList')} fullWidth />
            </View>
          ) : null}
          {canViewPayments ? (
            <View className="flex-1">
              <Button label="View Payments" variant="outline" onPress={() => navigation.navigate('Payments')} fullWidth />
            </View>
          ) : null}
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
              <View
                className={['mr-xs rounded-full px-sm py-[6px]', isActive ? 'bg-primary-600' : 'bg-neutral-100'].join(' ')}
              >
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
          <PurchaseOrderCard
            purchaseOrder={item}
            onPress={() => navigation.navigate('PurchaseOrderDetails', { purchaseOrderId: item.id })}
          />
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
            icon={<ShoppingCart size={40} color={colors.neutral[300]} />}
            title="No purchase orders yet"
            description="Purchase orders are created from a finalized quotation's own details screen."
          />
        }
        ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
      />
    </ScreenContainer>
  );
}
