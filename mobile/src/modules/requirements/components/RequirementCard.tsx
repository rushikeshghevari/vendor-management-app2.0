import { Pressable, Text, View } from 'react-native';
import { Badge, Card } from '@components/index';
import { formatDate } from '@utils/index';
import type { RequirementSummary } from '../types/requirements.types';
import {
  REQUIREMENT_STATUS_BADGE_VARIANT,
  REQUIREMENT_STATUS_LABEL,
} from './requirementStatusMeta';

export interface RequirementCardProps {
  requirement: RequirementSummary;
  onPress: () => void;
}

const PRIORITY_LABEL: Record<RequirementSummary['priority'], string> = {
  LOW: 'Low',
  NORMAL: 'Normal',
  HIGH: 'High',
  URGENT: 'Urgent',
};

const PRIORITY_BADGE_VARIANT: Record<RequirementSummary['priority'], 'danger' | 'warning' | 'neutral'> = {
  LOW: 'neutral',
  NORMAL: 'neutral',
  HIGH: 'warning',
  URGENT: 'danger',
};

/** List-row card: title, requirement number/department, required-by date, status + priority badges. */
export function RequirementCard({ requirement, onPress }: RequirementCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={requirement.title}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <Text className="flex-1 pr-sm text-base font-semibold text-neutral-900" numberOfLines={2}>
            {requirement.title}
          </Text>
          <Badge
            label={REQUIREMENT_STATUS_LABEL[requirement.status]}
            variant={REQUIREMENT_STATUS_BADGE_VARIANT[requirement.status]}
          />
        </View>

        <Text className="mt-xs text-xs text-neutral-500" numberOfLines={1}>
          {requirement.requirementNumber} · {requirement.department?.name ?? 'No department'}
        </Text>

        <View className="mt-sm flex-row items-center justify-between">
          <Text className="text-xs text-neutral-500">
            {requirement.requiredByDate ? `Needed by ${formatDate(requirement.requiredByDate)}` : 'No due date'}
          </Text>
          <Badge
            label={PRIORITY_LABEL[requirement.priority]}
            variant={PRIORITY_BADGE_VARIANT[requirement.priority]}
          />
        </View>
      </Card>
    </Pressable>
  );
}
