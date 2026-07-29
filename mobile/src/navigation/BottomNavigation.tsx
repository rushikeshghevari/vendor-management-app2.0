import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { colors, shadows } from '@theme/index';
import { TAB_ICON } from './tabIcons';

/**
 * Custom tab bar for `BottomTabs` — rounded top corners and a soft shadow
 * instead of React Navigation's default flat/bordered bar, per the
 * "premium enterprise appearance" nav spec. Only ever wired up as the
 * `tabBar` for the 4-route `BottomTabParamList` navigator, so indexing
 * `TAB_ICON` by `route.name` below is safe despite the generic
 * `BottomTabBarProps` typing `route.name` as a plain `string`.
 */
export function BottomNavigation({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[shadows.lg, { paddingBottom: Math.max(insets.bottom, 12) }]}
      className="flex-row rounded-t-2xl border border-b-0 border-neutral-100 bg-white pt-sm"
    >
      {state.routes.map((route, index) => {
        const descriptor = descriptors[route.key];
        if (!descriptor) return null;
        const { options } = descriptor;
        const isFocused = state.index === index;
        const Icon = TAB_ICON[route.name as keyof typeof TAB_ICON];
        const label = typeof options.title === 'string' ? options.title : route.name;

        const onPress = (): void => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={label}
            className="flex-1 items-center justify-center py-xs"
          >
            <Icon
              size={22}
              color={isFocused ? colors.primary[600] : colors.neutral[400]}
              strokeWidth={2.25}
            />
            <Text
              className={`mt-[2px] text-[11px] ${
                isFocused ? 'font-semibold text-primary-600' : 'font-medium text-neutral-400'
              }`}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
