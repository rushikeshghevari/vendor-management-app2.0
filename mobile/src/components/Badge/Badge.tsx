import { Text, View } from 'react-native';

export type BadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-neutral-100',
  primary: 'bg-primary-100',
  success: 'bg-success-50',
  warning: 'bg-warning-50',
  danger: 'bg-danger-50',
  info: 'bg-info-50',
};

const labelVariantClasses: Record<BadgeVariant, string> = {
  neutral: 'text-neutral-700',
  primary: 'text-primary-700',
  success: 'text-success-700',
  warning: 'text-warning-700',
  danger: 'text-danger-700',
  info: 'text-info-700',
};

/**
 * Small status pill — the generic building block for statuses that will
 * be defined per module later (requirement status, PO status, etc).
 */
export function Badge({ label, variant = 'neutral' }: BadgeProps) {
  return (
    <View className={['self-start rounded-full px-sm py-[2px]', variantClasses[variant]].join(' ')}>
      <Text className={['text-xs font-medium', labelVariantClasses[variant]].join(' ')}>
        {label}
      </Text>
    </View>
  );
}
