import { Pressable, Text, View } from 'react-native';
import { Paperclip } from 'lucide-react-native';
import { Badge, Card } from '@components/index';
import { colors } from '@theme/index';
import { formatCurrency, formatDate } from '@utils/index';
import type { QuotationSummary } from '../types/quotations.types';
import { QUOTATION_STATUS_BADGE_VARIANT, QUOTATION_STATUS_LABEL } from './quotationStatusMeta';

export interface QuotationCardProps {
  quotation: QuotationSummary;
  onPress: () => void;
}

export function QuotationCard({ quotation, onPress }: QuotationCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={quotation.companyName}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-sm">
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {quotation.companyName}
            </Text>
            <Text className="mt-[2px] text-xs text-neutral-500" numberOfLines={1}>
              {quotation.requirement.requirementNumber} · {quotation.requirement.title}
            </Text>
          </View>
          <Badge
            label={quotation.sourceMode === 'AI' ? 'AI' : 'Manual'}
            variant={quotation.sourceMode === 'AI' ? 'info' : 'neutral'}
          />
        </View>
        <View className="mt-sm flex-row items-center justify-between">
          <Text className="text-lg font-bold text-neutral-900">
            {formatCurrency(quotation.totalAmount, quotation.currency)}
          </Text>
          <Badge
            label={QUOTATION_STATUS_LABEL[quotation.status]}
            variant={QUOTATION_STATUS_BADGE_VARIANT[quotation.status]}
          />
        </View>
        <View className="mt-sm flex-row items-center justify-between border-t border-neutral-100 pt-sm">
          <Text className="text-xs text-neutral-400">{formatDate(quotation.createdAt)}</Text>
          <View className="flex-row items-center">
            <Paperclip size={12} color={colors.neutral[400]} />
            <Text className="ml-[2px] text-xs text-neutral-400">
              {quotation.attachmentCount} {quotation.attachmentCount === 1 ? 'attachment' : 'attachments'}
            </Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}
