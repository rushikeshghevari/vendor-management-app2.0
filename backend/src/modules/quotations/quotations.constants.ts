/**
 * Quotations module — constants.
 */

/** `>=95` -> auto-accepted, no review needed. */
export const CONFIDENCE_AUTO_ACCEPT_THRESHOLD = 95;
/** `80-94` -> shown to the user highlighted for review; `<80` -> `MANUAL_REQUIRED`. */
export const CONFIDENCE_REVIEW_THRESHOLD = 80;

export type ConfidenceTier = 'AUTO_ACCEPT' | 'REVIEW' | 'MANUAL_REQUIRED';

/** Classifies one extracted field's confidence per the feature brief's three-tier rule — used by `quotations.dto.ts`'s `toExtractedFieldDto` to attach a `tier` the mobile review screen renders as a badge, never persisted itself (confidence is the stored fact; the tier is a display-time function of it). */
export function getConfidenceTier(confidence: number): ConfidenceTier {
  if (confidence >= CONFIDENCE_AUTO_ACCEPT_THRESHOLD) {
    return 'AUTO_ACCEPT';
  }
  if (confidence >= CONFIDENCE_REVIEW_THRESHOLD) {
    return 'REVIEW';
  }
  return 'MANUAL_REQUIRED';
}

export const DEFAULT_QUOTATION_SORT_FIELD = 'createdAt';

/** MIME types `quotation-parser.service.ts` knows how to turn into AI-ready input — a subset of `shared/upload`'s broader `ALLOWED_UPLOAD_MIME_TYPES` (which also allows plain images/PDF for other modules); kept here since it's what "AI extraction actually supports" specifically means for this module. */
export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const MAX_FILES_PER_ATTACHMENT = 5;
