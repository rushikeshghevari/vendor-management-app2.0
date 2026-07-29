import { Linking, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, Headphones } from 'lucide-react-native';
import { colors, radius, spacing } from '@theme/index';

const SUPPORT_EMAIL = 'support@yourcompany.com';

/** Dark footer bar pointing users at the system administrator — this app has no self-service account recovery beyond what admins configure. */
export function Footer() {
  const handleEmailPress = (): void => {
    void Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
  };

  return (
    <LinearGradient
      colors={[colors.neutral[900], colors.neutral[800]]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        borderRadius: radius.lg,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
      }}
    >
      <View className="flex-row items-center">
        <View className="flex-[1.3] flex-row items-center">
          <View className="mr-xs h-8 w-8 items-center justify-center rounded-full bg-white">
            <Headphones size={15} color={colors.success[600]} strokeWidth={2.25} />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-semibold text-white">Need Help?</Text>
            <Text className="text-[11px] text-neutral-400" numberOfLines={1} adjustsFontSizeToFit>
              Contact System Administrator
            </Text>
          </View>
        </View>

        <View className="mx-xs h-9 w-px bg-white/15" />

        <Pressable
          onPress={handleEmailPress}
          accessibilityRole="button"
          className="flex-1 flex-row items-center justify-between"
        >
          <View className="flex-1">
            <Text className="text-[11px] text-neutral-400">Support Email</Text>
            <Text
              className="text-xs font-medium text-success-500"
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {SUPPORT_EMAIL}
            </Text>
          </View>
          <ChevronRight size={16} color={colors.neutral[400]} />
        </Pressable>
      </View>
    </LinearGradient>
  );
}
