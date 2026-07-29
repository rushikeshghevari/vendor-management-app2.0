import { Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors } from '@theme/index';

export interface FeatureCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Accent color for the icon badge — cards alternate blue/green to match the brand palette. */
  color?: 'primary' | 'success';
}

/** One compact tile in the login screen's single-row "what this system does" strip. */
export function FeatureCard({
  icon: Icon,
  title,
  description,
  color = 'primary',
}: FeatureCardProps) {
  const accent = color === 'success' ? colors.success[600] : colors.primary[600];
  const badgeClassName = color === 'success' ? 'bg-success-50' : 'bg-primary-50';

  return (
    <View className="flex-1 items-center rounded-lg border border-neutral-200 bg-white px-xs py-sm">
      <View className={`mb-xs h-8 w-8 items-center justify-center rounded-md ${badgeClassName}`}>
        <Icon size={16} color={accent} strokeWidth={2.25} />
      </View>
      <Text
        className="w-full text-center text-[10px] font-semibold text-neutral-900"
        numberOfLines={1}
      >
        {title}
      </Text>
      <Text
        className="mt-[2px] w-full text-center text-[9px] leading-3 text-neutral-500"
        numberOfLines={2}
      >
        {description}
      </Text>
    </View>
  );
}
