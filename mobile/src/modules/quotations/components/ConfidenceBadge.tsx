import { Badge } from '@components/index';
import type { ConfidenceTier } from '../types/quotations.types';

const TIER_META: Record<ConfidenceTier, { label: string; variant: 'success' | 'warning' | 'danger' }> = {
  AUTO_ACCEPT: { label: 'AI confident', variant: 'success' },
  REVIEW: { label: 'Review', variant: 'warning' },
  MANUAL_REQUIRED: { label: 'Check this', variant: 'danger' },
};

export interface ConfidenceBadgeProps {
  tier: ConfidenceTier;
  confidence: number;
}

/** Renders the feature brief's three-tier confidence rule as a badge — `>=95` auto-accept, `80-94` review, `<80` manual-required (thresholds live server-side, see `backend/.../quotations.constants.ts`'s `getConfidenceTier`; this only maps the tier the API already computed to a color/label). */
export function ConfidenceBadge({ tier, confidence }: ConfidenceBadgeProps) {
  const meta = TIER_META[tier];
  return <Badge label={`${meta.label} · ${confidence}%`} variant={meta.variant} />;
}
