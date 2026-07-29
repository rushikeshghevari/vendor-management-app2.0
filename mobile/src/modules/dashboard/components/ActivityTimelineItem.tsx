import { Text, View } from 'react-native';
import {
  CheckCircle2,
  FilePlus2,
  MessageSquare,
  RefreshCcw,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { colors } from '@theme/index';
import type { ActivityItem, ActivityType } from '../types/dashboard.types';

const TYPE_ICON: Record<ActivityType, LucideIcon> = {
  approval: CheckCircle2,
  submission: FilePlus2,
  comment: MessageSquare,
  'status-change': RefreshCcw,
  payment: Wallet,
};

const TYPE_COLOR: Record<ActivityType, { icon: string; bgClassName: string }> = {
  approval: { icon: colors.success[600], bgClassName: 'bg-success-50' },
  submission: { icon: colors.primary[600], bgClassName: 'bg-primary-50' },
  comment: { icon: colors.neutral[500], bgClassName: 'bg-neutral-100' },
  'status-change': { icon: colors.warning[600], bgClassName: 'bg-warning-50' },
  payment: { icon: colors.success[600], bgClassName: 'bg-success-50' },
};

export interface ActivityTimelineItemProps {
  activity: ActivityItem;
  /** Omits the connecting line below the icon for the last row in the list. */
  isLast?: boolean;
}

/** One entry in the Recent Activity vertical timeline — icon dot, connecting line, and an "actor action target" sentence. */
export function ActivityTimelineItem({ activity, isLast = false }: ActivityTimelineItemProps) {
  const Icon = TYPE_ICON[activity.type];
  const color = TYPE_COLOR[activity.type];

  return (
    <View className="flex-row">
      <View className="items-center">
        <View className={`h-8 w-8 items-center justify-center rounded-full ${color.bgClassName}`}>
          <Icon size={15} color={color.icon} strokeWidth={2.25} />
        </View>
        {isLast ? null : <View className="w-px flex-1 bg-neutral-200" />}
      </View>

      <View className={`ml-sm flex-1 ${isLast ? '' : 'pb-md'}`}>
        <Text className="text-sm text-neutral-700">
          <Text className="font-semibold text-neutral-900">{activity.actor}</Text> {activity.action}{' '}
          <Text className="font-medium text-neutral-900">{activity.target}</Text>
        </Text>
        <Text className="mt-[2px] text-xs text-neutral-400">{activity.timeLabel}</Text>
      </View>
    </View>
  );
}
