import { Pressable, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { colors } from '@theme/index';

export interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
}

/** "Section title + optional trailing action" row — reused above every dashboard-style section (Quick Actions, Pending Tasks, Recent Activity, and future module list screens). */
export function SectionHeader({ title, actionLabel, onActionPress }: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between">
      <Text className="text-lg font-bold text-neutral-900">{title}</Text>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          hitSlop={8}
          accessibilityRole="button"
          className="flex-row items-center"
        >
          <Text className="text-sm font-medium text-primary-600">{actionLabel}</Text>
          <ChevronRight size={16} color={colors.primary[600]} />
        </Pressable>
      ) : null}
    </View>
  );
}
