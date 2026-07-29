import { Pressable, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';

export interface QuickActionButtonProps {
  icon: LucideIcon;
  accentColor: string;
  accentBgClassName: string;
  label: string;
  onPress: () => void;
}

/** One tile in a "quick actions" row — icon badge over a short label. Generic enough to reuse anywhere a screen wants a shortcut grid, not just the dashboard's four. */
export function QuickActionButton({
  icon: Icon,
  accentColor,
  accentBgClassName,
  label,
  onPress,
}: QuickActionButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-1 items-center rounded-xl border border-neutral-200 bg-white py-md active:bg-neutral-50"
    >
      <View className={`h-11 w-11 items-center justify-center rounded-full ${accentBgClassName}`}>
        <Icon size={22} color={accentColor} strokeWidth={2.25} />
      </View>
      <Text className="mt-sm text-center text-xs font-medium text-neutral-700" numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}
