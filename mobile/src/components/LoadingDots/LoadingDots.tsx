import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '@theme/index';

const DOT_COLORS = [colors.primary[600], colors.success[600], colors.primary[600]] as const;

function Dot({ color, delay }: { color: string; delay: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(withTiming(1, { duration: 350 }), withTiming(0, { duration: 350 })),
        -1,
      ),
    );
  }, [delay, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.4 + progress.value * 0.6,
    transform: [{ scale: 0.6 + progress.value * 0.4 }],
  }));

  return (
    <Animated.View
      style={[
        { width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginHorizontal: 4 },
        style,
      ]}
    />
  );
}

/** Three-dot pulse in alternating brand colors — used wherever the app is waiting on something with no determinate progress. */
export function LoadingDots() {
  return (
    <View className="flex-row items-center justify-center">
      {DOT_COLORS.map((color, index) => (
        <Dot key={`${color}-${index}`} color={color} delay={index * 150} />
      ))}
    </View>
  );
}
