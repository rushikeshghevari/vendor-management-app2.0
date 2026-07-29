/**
 * Requirements module — constants.
 */

/** Fields the list endpoint may sort by — whitelisted so `sortBy` can never reach `.sort()` unvalidated. */
export const REQUIREMENT_SORTABLE_FIELDS = ['title', 'requirementNumber', 'createdAt', 'requiredByDate'] as const;
export type RequirementSortableField = (typeof REQUIREMENT_SORTABLE_FIELDS)[number];
export const DEFAULT_REQUIREMENT_SORT_FIELD: RequirementSortableField = 'createdAt';

/** `REQ-2026-000123` — year-wise sequence via the shared `Counter`, zero-padded to 6 digits (matches the width every other numbered document in this system uses). */
export const REQUIREMENT_NUMBER_SEQUENCE_LENGTH = 6;

export function formatRequirementNumber(year: number, seq: number): string {
  return `REQ-${year}-${String(seq).padStart(REQUIREMENT_NUMBER_SEQUENCE_LENGTH, '0')}`;
}
