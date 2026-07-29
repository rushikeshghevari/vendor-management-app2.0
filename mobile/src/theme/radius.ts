/** Kept in sync by convention with `theme.extend.borderRadius` in tailwind.config.js. */
export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  '2xl': 24,
  full: 9999,
} as const;

export type RadiusToken = keyof typeof radius;
