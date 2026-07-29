import { Pressable, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { shadows } from '@theme/index';

export interface KpiCardProps {
  icon: LucideIcon;
  /** Icon + accent color, e.g. `colors.primary[600]`. */
  accentColor: string;
  /** Icon badge background, e.g. `bg-primary-50`. */
  accentBgClassName: string;
  label: string;
  value: number | string;
  /** Short trend caption, e.g. "+4 this week" — omitted when there's nothing to show. */
  changeLabel?: string;
  onPress?: () => void;
}

/** A single enterprise-dashboard metric tile — icon badge, big value, label, optional trend. Generic enough for any KPI, not just the dashboard's four. */
export function KpiCard({
  icon: Icon,
  accentColor,
  accentBgClassName,
  label,
  value,
  changeLabel,
  onPress,
}: KpiCardProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      className="w-[48%] rounded-xl border border-neutral-200 bg-white p-md active:bg-neutral-50"
      style={shadows.sm}
    >
      <View className={`h-10 w-10 items-center justify-center rounded-lg ${accentBgClassName}`}>
        <Icon size={20} color={accentColor} strokeWidth={2.25} />
      </View>
      <Text className="mt-md text-2xl font-bold text-neutral-900">{value}</Text>
      <Text className="mt-[2px] text-sm text-neutral-500">{label}</Text>
      {changeLabel ? (
        <Text className="mt-xs text-xs font-medium text-neutral-400">{changeLabel}</Text>
      ) : null}
    </Pressable>
  );
}
