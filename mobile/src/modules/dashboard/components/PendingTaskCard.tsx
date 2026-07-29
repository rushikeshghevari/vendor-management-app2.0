import { Pressable, Text, View } from 'react-native';
import {
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  ShoppingCart,
  Wallet,
  type LucideIcon,
  Building2,
} from 'lucide-react-native';
import { Badge, type BadgeVariant } from '@components/index';
import { colors, shadows } from '@theme/index';
import type { PendingTask, PendingTaskType, TaskPriority } from '../types/dashboard.types';

const TYPE_ICON: Record<PendingTaskType, LucideIcon> = {
  requirement: ClipboardList,
  quotation: FileSpreadsheet,
  'purchase-order': ShoppingCart,
  payment: Wallet,
  vendor: Building2,
};

const TYPE_COLOR: Record<PendingTaskType, { icon: string; bgClassName: string }> = {
  requirement: { icon: colors.primary[600], bgClassName: 'bg-primary-50' },
  quotation: { icon: colors.success[600], bgClassName: 'bg-success-50' },
  'purchase-order': { icon: colors.primary[600], bgClassName: 'bg-primary-50' },
  payment: { icon: colors.success[600], bgClassName: 'bg-success-50' },
  vendor: { icon: colors.primary[600], bgClassName: 'bg-primary-50' },
};

const PRIORITY_VARIANT: Record<TaskPriority, BadgeVariant> = {
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export interface PendingTaskCardProps {
  task: PendingTask;
  onPress: () => void;
}

/** One row in the dashboard's Pending Tasks list — type icon, title/subtitle, due caption, and a priority badge. */
export function PendingTaskCard({ task, onPress }: PendingTaskCardProps) {
  const Icon = TYPE_ICON[task.type];
  const color = TYPE_COLOR[task.type];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="mb-sm flex-row items-center rounded-xl border border-neutral-200 bg-white p-md active:bg-neutral-50"
      style={shadows.sm}
    >
      <View className={`h-11 w-11 items-center justify-center rounded-lg ${color.bgClassName}`}>
        <Icon size={20} color={color.icon} strokeWidth={2.25} />
      </View>

      <View className="ml-sm flex-1">
        <Text className="text-sm font-semibold text-neutral-900" numberOfLines={1}>
          {task.title}
        </Text>
        <Text className="mt-[2px] text-xs text-neutral-500" numberOfLines={1}>
          {task.subtitle}
        </Text>
        <View className="mt-xs flex-row items-center justify-between">
          <Badge label={PRIORITY_LABEL[task.priority]} variant={PRIORITY_VARIANT[task.priority]} />
          <Text className="text-xs font-medium text-neutral-400">{task.dueLabel}</Text>
        </View>
      </View>

      <ChevronRight size={18} color={colors.neutral[300]} />
    </Pressable>
  );
}
