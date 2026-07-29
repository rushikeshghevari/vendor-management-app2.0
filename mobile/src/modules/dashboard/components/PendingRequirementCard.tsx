import { Pressable, Text, View } from 'react-native';
import { Building2, Calendar, ChevronRight, Paperclip, User } from 'lucide-react-native';
import { Badge, Card, type BadgeVariant } from '@components/index';
import { colors } from '@theme/index';
import { formatDate } from '@utils/index';
import type { DirectorPendingRequirement, DirectorPendingRequirementStatus } from '../types/dashboard.types';

const STATUS_LABEL: Record<DirectorPendingRequirementStatus, string> = {
  AWAITING_SELECTION: 'Awaiting Selection',
  AWAITING_FINALIZATION: 'Awaiting Finalization',
};

const STATUS_VARIANT: Record<DirectorPendingRequirementStatus, BadgeVariant> = {
  AWAITING_SELECTION: 'warning',
  AWAITING_FINALIZATION: 'info',
};

export interface PendingRequirementCardProps {
  requirement: DirectorPendingRequirement;
  onPress: () => void;
}

/** One row in the Director Dashboard's Pending Requirements list — the whole card is the "Review Requirement" tap target, mirroring `QuotationCard`. */
export function PendingRequirementCard({ requirement, onPress }: PendingRequirementCardProps) {
  const submittedByName = requirement.submittedBy
    ? `${requirement.submittedBy.firstName} ${requirement.submittedBy.lastName}`
    : '—';

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Review ${requirement.title}`}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-sm">
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {requirement.title}
            </Text>
            <Text className="mt-[2px] text-xs text-neutral-500">{requirement.requirementNumber}</Text>
          </View>
          <Badge label={STATUS_LABEL[requirement.status]} variant={STATUS_VARIANT[requirement.status]} />
        </View>

        <View className="mt-sm flex-row items-center">
          <Building2 size={13} color={colors.neutral[400]} />
          <Text className="ml-xs text-xs text-neutral-500" numberOfLines={1}>
            {requirement.department?.name ?? '—'}
          </Text>
        </View>
        <View className="mt-xs flex-row items-center">
          <User size={13} color={colors.neutral[400]} />
          <Text className="ml-xs text-xs text-neutral-500" numberOfLines={1}>
            {submittedByName}
          </Text>
        </View>
        <View className="mt-xs flex-row items-center justify-between">
          <View className="flex-row items-center">
            <Calendar size={13} color={colors.neutral[400]} />
            <Text className="ml-xs text-xs text-neutral-500">
              {requirement.submittedDate ? formatDate(requirement.submittedDate) : '—'}
            </Text>
          </View>
          <View className="flex-row items-center">
            <Paperclip size={13} color={colors.neutral[400]} />
            <Text className="ml-xs text-xs text-neutral-500">
              {requirement.quotationCount} {requirement.quotationCount === 1 ? 'quotation' : 'quotations'}
            </Text>
          </View>
        </View>

        <View className="mt-sm flex-row items-center justify-end border-t border-neutral-100 pt-sm">
          <Text className="mr-[2px] text-xs font-semibold text-primary-600">Review Requirement</Text>
          <ChevronRight size={16} color={colors.primary[600]} />
        </View>
      </Card>
    </Pressable>
  );
}
