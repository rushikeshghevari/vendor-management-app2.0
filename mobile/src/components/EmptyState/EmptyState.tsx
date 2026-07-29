import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@components/Button';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Generic "nothing here yet" placeholder for empty lists, used across every module. */
export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center px-lg py-2xl">
      {icon}
      <Text className="mt-md text-center text-lg font-semibold text-neutral-900">{title}</Text>
      {description ? (
        <Text className="mt-xs text-center text-sm text-neutral-500">{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <View className="mt-lg">
          <Button label={actionLabel} onPress={onAction} variant="outline" size="sm" />
        </View>
      ) : null}
    </View>
  );
}
