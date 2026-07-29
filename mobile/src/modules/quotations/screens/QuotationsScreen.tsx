import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FileSpreadsheet, Sparkles, PenLine } from 'lucide-react-native';
import { EmptyState, ErrorState, Fab, Loader, Modal, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { QuotationCard } from '../components';
import { useGetQuotationsQuery } from '../services/quotations.api';
import type { QuotationStatus, QuotationSummary } from '../types/quotations.types';

type Props = NativeStackScreenProps<MainStackParamList, 'Quotations'>;

const PAGE_SIZE = 20;

const STATUS_FILTERS: { label: string; value: QuotationStatus | undefined }[] = [
  { label: 'All', value: undefined },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Finalized', value: 'FINALIZED' },
  { label: 'Submitted', value: 'SUBMITTED' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Rejected', value: 'REJECTED' },
];

/**
 * Quotation feed — AI-assisted or manual, all in one list (see the
 * `sourceMode` badge on each row). Same server-side infinite-scroll
 * pagination pattern as `UsersListScreen`/`DepartmentsListScreen`. The FAB
 * opens a two-choice sheet ("AI-assisted" -> `UploadQuotation`, "Manual
 * entry" -> `ManualQuotationEntry`) rather than picking one path for
 * itself — "AI should help users. AI must never be mandatory."
 */
export function QuotationsScreen({ navigation }: Props) {
  const isAccounts = useAppSelector((state) => state.auth.user?.role === 'ACCOUNTS_DEPARTMENT');
  const [statusFilter, setStatusFilter] = useState<QuotationStatus | undefined>(isAccounts ? 'FINALIZED' : undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<QuotationSummary[]>([]);
  const [isCreateSheetOpen, setIsCreateSheetOpen] = useState(false);

  const [prevStatusFilter, setPrevStatusFilter] = useState(statusFilter);
  if (statusFilter !== prevStatusFilter) {
    setPrevStatusFilter(statusFilter);
    setPage(1);
  }

  const { data, isFetching, isError, refetch } = useGetQuotationsQuery({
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
      <ScreenContainer title="Quotations" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError && items.length === 0) {
    return (
      <ScreenContainer title="Quotations" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load quotations"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Quotations" showBack scrollable={false}>
      <View className="px-lg pb-sm pt-md">
        <View className="flex-row flex-wrap gap-xs">
          {(isAccounts ? STATUS_FILTERS.filter((filter) => filter.value === 'FINALIZED') : STATUS_FILTERS).map((filter) => {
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

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <QuotationCard
            quotation={item}
            onPress={() => navigation.navigate('QuotationDetails', { quotationId: item.id })}
          />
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
            icon={<FileSpreadsheet size={40} color={colors.neutral[300]} />}
            title="No quotations yet"
            description="Upload a vendor's quotation document or enter one manually to get started."
          />
        }
        ListFooterComponent={isFetching && page > 1 ? <Loader /> : null}
      />

      {!isAccounts ? <Fab icon={FileSpreadsheet} onPress={() => setIsCreateSheetOpen(true)} accessibilityLabel="Add quotation" /> : null}

      <Modal visible={isCreateSheetOpen} onClose={() => setIsCreateSheetOpen(false)} title="Add a quotation">
        <Pressable
          onPress={() => {
            setIsCreateSheetOpen(false);
            navigation.navigate('UploadQuotation');
          }}
          accessibilityRole="button"
          className="flex-row items-center rounded-md border border-neutral-200 p-md active:bg-neutral-50"
        >
          <View className="mr-sm h-9 w-9 items-center justify-center rounded-full bg-primary-50">
            <Sparkles size={18} color={colors.primary[600]} />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-neutral-900">AI-assisted upload</Text>
            <Text className="text-xs text-neutral-500">Upload a document and let AI extract the details</Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            setIsCreateSheetOpen(false);
            navigation.navigate('ManualQuotationEntry', {});
          }}
          accessibilityRole="button"
          className="mt-sm flex-row items-center rounded-md border border-neutral-200 p-md active:bg-neutral-50"
        >
          <View className="mr-sm h-9 w-9 items-center justify-center rounded-full bg-neutral-100">
            <PenLine size={18} color={colors.neutral[700]} />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-neutral-900">Manual entry</Text>
            <Text className="text-xs text-neutral-500">Type in every field yourself, no document needed</Text>
          </View>
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}
