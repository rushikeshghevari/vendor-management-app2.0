import { Platform } from 'react-native';

/**
 * Type scale + weights. Font family defaults to the OS system font;
 * swap `fontFamily.sans` once custom fonts are added under
 * `src/assets/fonts` and loaded via `expo-font`.
 */
export const fontFamily = {
  sans: Platform.select({ ios: 'System', android: 'Roboto', default: 'System' }),
} as const;

export const fontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const lineHeight = {
  xs: 16,
  sm: 20,
  base: 24,
  lg: 28,
  xl: 28,
  '2xl': 32,
  '3xl': 38,
  '4xl': 44,
} as const;

export const typography = { fontFamily, fontSize, fontWeight, lineHeight } as const;

export type FontSizeToken = keyof typeof fontSize;
