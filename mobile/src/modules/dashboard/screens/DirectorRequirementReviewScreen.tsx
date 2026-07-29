import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Loader, ScreenContainer } from '@components/index';
import { describeError, formatCurrency, formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useGetRequirementByIdQuery } from '@modules/requirements';
import { QUOTATION_STATUS_BADGE_VARIANT, QUOTATION_STATUS_LABEL } from '@modules/quotations/components';
import { useGetQuotationsQuery, useLazyGetQuotationByIdQuery } from '@modules/quotations';
import type { QuotationSummary } from '@modules/quotations';

type Props = NativeStackScreenProps<MainStackParamList, 'DirectorRequirementReview'>;

function QuotationReviewCard({
  quotation,
  onViewPdf,
  onViewDetails,
  isViewingPdf,
}: {
  quotation: QuotationSummary;
  onViewPdf: () => void;
  onViewDetails: () => void;
  isViewingPdf: boolean;
}) {
  return (
    <Card shadow="sm" className="mb-sm">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-sm">
          <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
            {quotation.companyName}
          </Text>
          <Text className="mt-[2px] text-xs text-neutral-400">Created {formatDate(quotation.createdAt)}</Text>
        </View>
        <Badge
          label={QUOTATION_STATUS_LABEL[quotation.status]}
          variant={QUOTATION_STATUS_BADGE_VARIANT[quotation.status]}
        />
      </View>

      <Text className="mt-sm text-lg font-bold text-neutral-900">
        {formatCurrency(quotation.totalAmount, quotation.currency)}
      </Text>

      <View className="mt-sm flex-row gap-x-sm border-t border-neutral-100 pt-sm">
        <View className="flex-1">
          <Button label="View PDF" variant="outline" onPress={onViewPdf} loading={isViewingPdf} fullWidth />
        </View>
        <View className="flex-1">
          <Button label="View Details" onPress={onViewDetails} fullWidth />
        </View>
      </View>
    </Card>
  );
}

/**
 * Director's Requirement Review — Requirement details/items/department/
 * requester/budget, an attachments + quotation-summary rollup, every
 * submitted quotation (View PDF / View Details), and Compare Quotations.
 * "Only Director can: Select Winning Quotation, Finalize Quotation" is
 * deliberately NOT duplicated here — "View Details" pushes to the existing
 * `QuotationDetailsScreen`, where Select/Finalize (each behind its own
 * confirmation dialog, each gated server-side by `quotations:select`/
 * `quotations:finalize`) already live.
 */
export function DirectorRequirementReviewScreen({ route, navigation }: Props) {
  const { requirementId } = route.params;
  const {
    data: requirement,
    isFetching: isRequirementFetching,
    isError: isRequirementError,
    refetch: refetchRequirement,
  } = useGetRequirementByIdQuery(requirementId, { refetchOnMountOrArgChange: true });
  const {
    data: quotationsResult,
    isFetching: isQuotationsFetching,
    isError: isQuotationsError,
    refetch: refetchQuotations,
    // Same stale-cache issue as `DirectorDashboardScreen` — a quotation's
    // status (Submitted -> Selected/Not Selected/Finalized) changes on
    // this exact list every time a Director acts on it, so a remount
    // without a fresh fetch would show a stale status/company/price.
  } = useGetQuotationsQuery({ requirement: requirementId }, { refetchOnMountOrArgChange: true });
  const [fetchQuotation] = useLazyGetQuotationByIdQuery();
  const [viewingQuotationId, setViewingQuotationId] = useState<string | null>(null);

  const handleViewPdf = async (quotationId: string) => {
    setViewingQuotationId(quotationId);
    try {
      const detail = await fetchQuotation(quotationId).unwrap();
      const firstFile = detail.attachments[0];
      if (!firstFile) {
        Alert.alert('No document', 'This quotation has no uploaded document to view.');
        return;
      }
      navigation.navigate('PdfViewer', {
        attachmentId: firstFile.attachmentId,
        fileId: firstFile.fileId,
        originalName: firstFile.originalName,
      });
    } catch (error) {
      Alert.alert('Could not open file', describeError(error));
    } finally {
      setViewingQuotationId(null);
    }
  };

  if ((isRequirementFetching && !requirement) || (isQuotationsFetching && !quotationsResult)) {
    return (
      <ScreenContainer title="Review Requirement" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isRequirementError || isQuotationsError || !requirement || !quotationsResult) {
    return (
      <ScreenContainer title="Review Requirement" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load this requirement"
          onRetry={() => {
            void refetchRequirement();
            void refetchQuotations();
          }}
        />
      </ScreenContainer>
    );
  }

  const quotations = quotationsResult.items;
  const totalAttachments = quotations.reduce((sum, quotation) => sum + quotation.attachmentCount, 0);
  const amounts = quotations.map((quotation) => quotation.totalAmount);
  const lowestAmount = amounts.length > 0 ? Math.min(...amounts) : null;
  const highestAmount = amounts.length > 0 ? Math.max(...amounts) : null;
  const currency = quotations[0]?.currency ?? 'INR';

  return (
    <ScreenContainer title="Review Requirement" showBack>
      <View className="px-lg pt-md">
        <Card>
          <Text className="text-lg font-bold text-neutral-900">{requirement.title}</Text>
          <Text className="mt-[2px] text-xs text-neutral-500">{requirement.requirementNumber}</Text>
          {requirement.description ? (
            <Text className="mt-sm text-sm text-neutral-700">{requirement.description}</Text>
          ) : null}
        </Card>

        <Card className="mt-md">
          <DetailRow label="Department" value={requirement.department?.name ?? '—'} />
          <DetailRow
            label="Requester"
            value={requirement.requestedBy ? `${requirement.requestedBy.firstName} ${requirement.requestedBy.lastName}` : '—'}
          />
          <DetailRow
            label="Budget"
            value={requirement.estimatedBudget !== null ? formatCurrency(requirement.estimatedBudget) : 'Not specified'}
          />
        </Card>

        <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">
          Requested Items ({requirement.items.length})
        </Text>
        {requirement.items.map((item) => (
          <Card key={item.id} className="mb-sm">
            <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
            <Text className="mt-[2px] text-xs text-neutral-500">
              {item.quantity} {item.unit}
              {item.estimatedUnitPrice !== null ? ` · est. ${formatCurrency(item.estimatedUnitPrice)}/unit` : ''}
            </Text>
          </Card>
        ))}

        <Card className="mt-lg">
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Quotation Summary</Text>
          <DetailRow label="Quotations submitted" value={String(quotations.length)} />
          <DetailRow label="Attachments" value={String(totalAttachments)} />
          <DetailRow
            label="Price range"
            value={
              lowestAmount !== null && highestAmount !== null
                ? lowestAmount === highestAmount
                  ? formatCurrency(lowestAmount, currency)
                  : `${formatCurrency(lowestAmount, currency)} – ${formatCurrency(highestAmount, currency)}`
                : '—'
            }
          />
        </Card>

        <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">Quotations ({quotations.length})</Text>
        {quotations.length === 0 ? (
          <Text className="mb-sm text-xs text-neutral-400">No quotations submitted yet.</Text>
        ) : (
          quotations.map((quotation) => (
            <QuotationReviewCard
              key={quotation.id}
              quotation={quotation}
              isViewingPdf={viewingQuotationId === quotation.id}
              onViewPdf={() => void handleViewPdf(quotation.id)}
              onViewDetails={() => navigation.navigate('QuotationDetails', { quotationId: quotation.id })}
            />
          ))
        )}

        {quotations.length >= 2 ? (
          <View className="mb-2xl mt-sm">
            <Button
              label="Compare Quotations"
              variant="outline"
              onPress={() => navigation.navigate('QuotationComparison', { requirementId })}
              fullWidth
            />
          </View>
        ) : (
          <View className="mb-2xl" />
        )}
      </View>
    </ScreenContainer>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-xs flex-row items-center justify-between">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="max-w-[70%] text-right text-xs font-medium text-neutral-800">{value}</Text>
    </View>
  );
}
