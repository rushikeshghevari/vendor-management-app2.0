import { Platform } from 'react-native';
import type { ViewStyle } from 'react-native';

/**
 * Cross-platform elevation tokens. NativeWind's shadow utilities don't
 * map cleanly to Android `elevation`, so components that need real
 * elevation should spread one of these into their `style` prop instead
 * of relying on Tailwind shadow classes.
 */
function makeShadow(elevation: number, opacity: number, radius: number, height: number): ViewStyle {
  return Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height },
      shadowOpacity: opacity,
      shadowRadius: radius,
    },
    android: { elevation },
    default: {},
  }) as ViewStyle;
}

export const shadows = {
  none: makeShadow(0, 0, 0, 0),
  sm: makeShadow(2, 0.06, 2, 1),
  md: makeShadow(4, 0.08, 6, 2),
  lg: makeShadow(8, 0.1, 12, 4),
  xl: makeShadow(12, 0.12, 20, 8),
} as const;

export type ShadowToken = keyof typeof shadows;
