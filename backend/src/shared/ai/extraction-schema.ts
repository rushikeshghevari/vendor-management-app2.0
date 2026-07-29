import { z } from 'zod';
import type { ExtractedQuotationData } from './ai.provider';

/**
 * Shared between every `AiProvider` implementation — the exact JSON shape
 * asked of the model (`buildExtractionPrompt`) and the runtime validator
 * for whatever comes back (`parseExtractionResponse`). Centralized here
 * rather than duplicated per-provider so `GeminiProvider`/`OpenAiProvider`
 * only differ in *how* they call their SDK, not in what "a correct
 * extraction result" means.
 */

const extractedFieldSchema = z.object({
  value: z.union([z.string(), z.number()]),
  confidence: z.coerce.number().min(0).max(100),
});

const extractedItemSchema = z.object({
  itemName: extractedFieldSchema,
  specification: extractedFieldSchema,
  quantity: extractedFieldSchema,
  unit: extractedFieldSchema,
  unitPrice: extractedFieldSchema,
  discount: extractedFieldSchema,
  gst: extractedFieldSchema,
  subtotal: extractedFieldSchema,
});

const extractedQuotationSchema = z.object({
  quotationNumber: extractedFieldSchema,
  quotationDate: extractedFieldSchema,
  vendorName: extractedFieldSchema,
  ownerName: extractedFieldSchema,
  vendorAddress: extractedFieldSchema,
  gstNumber: extractedFieldSchema,
  panNumber: extractedFieldSchema,
  contactPerson: extractedFieldSchema,
  phone: extractedFieldSchema,
  email: extractedFieldSchema,
  currency: extractedFieldSchema,
  items: z.array(extractedItemSchema),
  grandTotal: extractedFieldSchema,
  deliveryTime: extractedFieldSchema,
  paymentTerms: extractedFieldSchema,
  warranty: extractedFieldSchema,
  remarks: extractedFieldSchema,
});

/** A blank field the model didn't find anything for — `confidence: 0` so it always lands in the "require manual verification" tier rather than being silently treated as a real (empty-string) extraction. */
function emptyField<T extends string | number = string>(fallback: T): { value: T; confidence: number } {
  return { value: fallback, confidence: 0 };
}

/** The all-empty result `AIExtractionService` falls back to when a provider's response fails to parse at all — never thrown, so one malformed model response degrades to "everything needs manual verification" instead of failing the whole upload. */
export function emptyExtractionResult(): ExtractedQuotationData {
  return {
    quotationNumber: emptyField(''),
    quotationDate: emptyField(''),
    vendorName: emptyField(''),
    ownerName: emptyField(''),
    vendorAddress: emptyField(''),
    gstNumber: emptyField(''),
    panNumber: emptyField(''),
    contactPerson: emptyField(''),
    phone: emptyField(''),
    email: emptyField(''),
    currency: emptyField('INR'),
    items: [],
    grandTotal: emptyField(0),
    deliveryTime: emptyField(''),
    paymentTerms: emptyField(''),
    warranty: emptyField(''),
    remarks: emptyField(''),
  };
}

/**
 * Strips a ```json ... ``` (or bare ```...```) fence around a model's
 * response before parsing — `buildExtractionPrompt` explicitly asks for
 * "no markdown fences," but models don't always comply, and this is a
 * cheap enough safety net that there's no reason to let a wrapped response
 * fail parsing when the JSON inside it is perfectly valid.
 */
export function safeJsonParse(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenced ? (fenced[1] ?? trimmed) : trimmed;
  return JSON.parse(candidate);
}

/**
 * Validates and normalizes a provider's raw JSON response. Never throws —
 * a response that fails schema validation (missing fields, wrong types,
 * the model wrapping its answer in prose despite instructions not to)
 * degrades to `emptyExtractionResult()` rather than surfacing a 500 to the
 * user; `AIExtractionService` records the parse failure and the workflow
 * continues in manual mode, matching "AI must never be mandatory."
 */
export function parseExtractionResponse(raw: unknown): ExtractedQuotationData {
  const result = extractedQuotationSchema.safeParse(raw);
  if (!result.success) {
    return emptyExtractionResult();
  }
  return result.data as ExtractedQuotationData;
}

/** The exact JSON shape both providers ask the model to return — kept in one place so `GeminiProvider`/`OpenAiProvider` never drift out of sync with each other or with `extractedQuotationSchema` above. */
export function buildExtractionPrompt(): string {
  return `You are extracting structured data from a vendor quotation document (PDF, image, or spreadsheet text).

Return ONLY a single JSON object — no markdown fences, no commentary — with EXACTLY this shape:

{
  "quotationNumber": { "value": string, "confidence": number },
  "quotationDate": { "value": string, "confidence": number },
  "vendorName": { "value": string, "confidence": number },
  "ownerName": { "value": string, "confidence": number },
  "vendorAddress": { "value": string, "confidence": number },
  "gstNumber": { "value": string, "confidence": number },
  "panNumber": { "value": string, "confidence": number },
  "contactPerson": { "value": string, "confidence": number },
  "phone": { "value": string, "confidence": number },
  "email": { "value": string, "confidence": number },
  "currency": { "value": string, "confidence": number },
  "items": [
    {
      "itemName": { "value": string, "confidence": number },
      "specification": { "value": string, "confidence": number },
      "quantity": { "value": number, "confidence": number },
      "unit": { "value": string, "confidence": number },
      "unitPrice": { "value": number, "confidence": number },
      "discount": { "value": number, "confidence": number },
      "gst": { "value": number, "confidence": number },
      "subtotal": { "value": number, "confidence": number }
    }
  ],
  "grandTotal": { "value": number, "confidence": number },
  "deliveryTime": { "value": string, "confidence": number },
  "paymentTerms": { "value": string, "confidence": number },
  "warranty": { "value": string, "confidence": number },
  "remarks": { "value": string, "confidence": number }
}

Rules:
- "confidence" is your own confidence in that specific value, 0-100 (integer).
- If a field genuinely isn't present in the document, still include it with an empty string (or 0 for numeric fields) and confidence 0 — never omit a key.
- "discount" and "gst" per item are percentages (e.g. 5 for 5%), not amounts.
- "quotationDate" should be an ISO date string (YYYY-MM-DD) if the source date can be parsed unambiguously; otherwise return the raw text you found with a lower confidence.
- "items" must have one entry per distinct line item in the document; if there are no clearly itemized lines, return an empty array rather than guessing.
- Return the JSON object and nothing else.`;
}
