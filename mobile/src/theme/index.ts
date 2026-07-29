import { colors } from './colors';
import { typography } from './typography';
import { spacing } from './spacing';
import { radius } from './radius';
import { shadows } from './shadows';

export { colors } from './colors';
export type { ColorScale } from './colors';
export { typography, fontFamily, fontSize, fontWeight, lineHeight } from './typography';
export type { FontSizeToken } from './typography';
export { spacing } from './spacing';
export type { SpacingToken } from './spacing';
export { radius } from './radius';
export type { RadiusToken } from './radius';
export { shadows } from './shadows';
export type { ShadowToken } from './shadows';

/** Convenience aggregate for contexts that want the whole design system in one import. */
export const theme = { colors, typography, spacing, radius, shadows } as const;
