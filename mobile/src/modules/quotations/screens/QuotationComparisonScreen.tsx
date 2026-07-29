import { useEffect, useState } from 'react';
import { Alert, Pressable, Share, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowDown, ArrowUp, Award, Download, Scale } from 'lucide-react-native';
import { Badge, Card, EmptyState, ErrorState, Input, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import { formatCurrency } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useGetQuotationComparisonQuery, useLazyExportQuotationComparisonQuery } from '../services/quotations.api';
import type { ComparisonSortField } from '../types/quotations.types';

type Props = NativeStackScreenProps<MainStackParamList, 'QuotationComparison'>;

const SEARCH_DEBOUNCE_MS = 350;

const SORT_FIELDS: { label: string; value: ComparisonSortField }[] = [
  { label: 'Price', value: 'totalAmount' },
  { label: 'Delivery', value: 'deliveryTimelineDays' },
  { label: 'Vendor', value: 'companyName' },
];

/**
 * Side-by-side comparison for every quotation received against one
 * requirement — `ComparisonService` (backend) computes the highlights
 * (lowest price / best delivery / best warranty) from the *complete*
 * quotation set first; the `sortBy`/`search`/`minPrice`/`maxPrice` params
 * added here only reorder/narrow the returned `rows`, so narrowing the
 * view can never make a badge look wrong. CSV export reuses the same
 * filters and shares the raw text via the OS share sheet (no
 * `expo-sharing` dependency needed for that).
 */
export function QuotationComparisonScreen({ route, navigation }: Props) {
  const { requirementId } = route.params;

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<ComparisonSortField | undefined>(undefined);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const queryArgs = {
    requirementId,
    sortBy,
    sortOrder,
    search: debouncedSearch || undefined,
    minPrice: minPrice ? Number(minPrice) : undefined,
    maxPrice: maxPrice ? Number(maxPrice) : undefined,
  };

  const { data: comparison, isFetching, isError, refetch } = useGetQuotationComparisonQuery(queryArgs);
  const [triggerExport, { isFetching: isExporting }] = useLazyExportQuotationComparisonQuery();

  const handleSortPress = (field: ComparisonSortField) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handleExport = async () => {
    try {
      const csv = await triggerExport(queryArgs).unwrap();
      await Share.share({ title: 'Quotation comparison', message: csv });
    } catch {
      Alert.alert('Export failed', 'Could not generate the comparison export. Please try again.');
    }
  };

  if (isFetching && !comparison) {
    return (
      <ScreenContainer title="Compare quotations" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !comparison) {
    return (
      <ScreenContainer title="Compare quotations" showBack scrollable={false}>
        <ErrorState title="Couldn't load the comparison" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Compare quotations" showBack>
      <View className="px-lg pt-md">
        <View className="mb-sm flex-row items-center justify-between">
          <Text className="flex-1 pr-sm text-xs text-neutral-500" numberOfLines={1}>
            {comparison.requirement.requirementNumber} · {comparison.requirement.title}
          </Text>
          <Pressable onPress={() => void handleExport()} accessibilityRole="button" className="flex-row items-center" disabled={isExporting}>
            <Download size={16} color={colors.primary[600]} />
            <Text className="ml-[2px] text-xs font-medium text-primary-600">{isExporting ? 'Exporting…' : 'Export'}</Text>
          </Pressable>
        </View>

        <Input value={search} onChangeText={setSearch} placeholder="Search vendor…" />

        <View className="mt-sm flex-row gap-x-sm">
          <View className="flex-1">
            <Input value={minPrice} onChangeText={setMinPrice} placeholder="Min price" keyboardType="decimal-pad" />
          </View>
          <View className="flex-1">
            <Input value={maxPrice} onChangeText={setMaxPrice} placeholder="Max price" keyboardType="decimal-pad" />
          </View>
        </View>

        <View className="mt-sm flex-row flex-wrap gap-xs">
          {SORT_FIELDS.map((field) => {
            const isActive = sortBy === field.value;
            return (
              <Pressable
                key={field.value}
                onPress={() => handleSortPress(field.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                className={['flex-row items-center rounded-full px-sm py-[6px]', isActive ? 'bg-primary-600' : 'bg-neutral-100'].join(' ')}
              >
                <Text className={['text-xs font-medium', isActive ? 'text-white' : 'text-neutral-600'].join(' ')}>{field.label}</Text>
                {isActive ? (
                  sortOrder === 'asc' ? (
                    <ArrowUp size={12} color={colors.white} style={{ marginLeft: 4 }} />
                  ) : (
                    <ArrowDown size={12} color={colors.white} style={{ marginLeft: 4 }} />
                  )
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <View className="mt-md">
          {comparison.rows.length === 0 ? (
            <EmptyState
              icon={<Scale size={40} color={colors.neutral[300]} />}
              title="No quotations to compare"
              description="Upload or enter at least one quotation for this requirement, or try different filters."
            />
          ) : (
            comparison.rows.map((row) => {
              const isRecommended = row.quotationId === comparison.recommendedQuotationId;
              return (
                <Pressable
                  key={row.quotationId}
                  onPress={() => navigation.navigate('QuotationDetails', { quotationId: row.quotationId })}
                  accessibilityRole="button"
                >
                  <Card shadow="sm" className={['mb-sm', isRecommended ? 'border-2 border-primary-500' : ''].join(' ')}>
                    <View className="flex-row items-start justify-between">
                      <View className="flex-1 pr-sm">
                        <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
                          {row.vendor.companyName}
                        </Text>
                        <Text className="mt-[2px] text-lg font-bold text-neutral-900">
                          {formatCurrency(row.totalAmount, row.currency)}
                        </Text>
                      </View>
                      {isRecommended ? (
                        <View className="flex-row items-center">
                          <Award size={14} color={colors.primary[600]} />
                          <Text className="ml-[2px] text-xs font-semibold text-primary-600">Recommended</Text>
                        </View>
                      ) : null}
                    </View>

                    <View className="mt-sm flex-row flex-wrap gap-xs">
                      {row.isLowestPrice ? <Badge label="Lowest price" variant="success" /> : null}
                      {row.isBestDelivery ? <Badge label="Best delivery" variant="info" /> : null}
                      {row.isBestWarranty ? <Badge label="Best warranty" variant="primary" /> : null}
                    </View>

                    <View className="mt-sm border-t border-neutral-100 pt-sm">
                      <DetailLine label="Delivery" value={row.deliveryTimelineDays !== null ? `${row.deliveryTimelineDays} days` : '—'} />
                      <DetailLine label="Warranty" value={row.warranty ?? '—'} />
                      <DetailLine label="Payment terms" value={row.paymentTerms ?? '—'} />
                      <DetailLine label="Avg. GST" value={row.averageGstRate !== null ? `${row.averageGstRate.toFixed(1)}%` : '—'} />
                      <DetailLine label="Avg. discount" value={row.averageDiscountPercent !== null ? `${row.averageDiscountPercent.toFixed(1)}%` : '—'} />
                    </View>
                  </Card>
                </Pressable>
              );
            })
          )}
        </View>
        <View className="h-2xl" />
      </View>
    </ScreenContainer>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-[2px] flex-row items-center justify-between">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="text-xs font-medium text-neutral-700">{value}</Text>
    </View>
  );
}
