/** Kept in sync by convention with `theme.extend.spacing` in tailwind.config.js. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  '2xl': 48,
  '3xl': 64,
} as const;

export type SpacingToken = keyof typeof spacing;
