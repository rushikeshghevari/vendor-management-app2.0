import { useCallback } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type PressableProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight } from 'lucide-react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, radius, spacing } from '@theme/index';

export interface GradientButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  loading?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Primary call-to-action button: full-width primary→success gradient
 * fill, trailing arrow, a spring-like press-in/out scale, and
 * loading/disabled states. `expo-linear-gradient`/`Animated.View` aren't
 * NativeWind-interop'd in this project, so their own layout is styled
 * inline with theme tokens rather than `className` — only the plain
 * `Text`/`View` children use `className`.
 */
export function GradientButton({
  label,
  loading = false,
  disabled,
  onPressIn,
  onPressOut,
  ...pressableProps
}: GradientButtonProps) {
  const scale = useSharedValue(1);
  const isDisabled = disabled === true || loading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: isDisabled ? 0.6 : 1,
  }));

  const handlePressIn = useCallback(
    (event: GestureResponderEvent) => {
      // Mutating `.value` is Reanimated's documented API for driving a
      // shared value — the react-hooks "immutability" rule (React
      // Compiler) doesn't know about that special case and flags it as a
      // regular variable mutation.
      // eslint-disable-next-line react-hooks/immutability
      scale.value = withSpring(0.97, { damping: 15, stiffness: 300 });
      onPressIn?.(event);
    },
    [onPressIn, scale],
  );

  const handlePressOut = useCallback(
    (event: GestureResponderEvent) => {
      // eslint-disable-next-line react-hooks/immutability
      scale.value = withSpring(1, { damping: 12, stiffness: 250 });
      onPressOut?.(event);
    },
    [onPressOut, scale],
  );

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: false }}
      style={[{ width: '100%' }, animatedStyle]}
      {...pressableProps}
    >
      <LinearGradient
        colors={[colors.primary[600], colors.success[600]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: radius.xl,
          minHeight: 54,
          paddingHorizontal: spacing.lg,
          overflow: 'hidden',
        }}
      >
        <LinearGradient
          colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '55%' }}
          pointerEvents="none"
        />
        {loading ? (
          <ActivityIndicator size="small" color={colors.white} />
        ) : (
          <>
            <Text className="text-base font-semibold text-white">{label}</Text>
            <View className="ml-sm">
              <ArrowRight size={24} color={colors.white} strokeWidth={2.5} />
            </View>
          </>
        )}
      </LinearGradient>
    </AnimatedPressable>
  );
}
