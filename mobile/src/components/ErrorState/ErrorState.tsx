import { Text, View } from 'react-native';
import { Button } from '@components/Button';

export interface ErrorStateProps {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
}

/** Generic error placeholder (failed fetch, unexpected error) with an optional retry action. */
export function ErrorState({
  title = 'Something went wrong',
  description = 'Please try again.',
  retryLabel = 'Retry',
  onRetry,
}: ErrorStateProps) {
  return (
    <View className="flex-1 items-center justify-center px-lg py-2xl">
      <Text className="text-center text-lg font-semibold text-danger-600">{title}</Text>
      <Text className="mt-xs text-center text-sm text-neutral-500">{description}</Text>
      {onRetry ? (
        <View className="mt-lg">
          <Button label={retryLabel} onPress={onRetry} variant="danger" size="sm" />
        </View>
      ) : null}
    </View>
  );
}
