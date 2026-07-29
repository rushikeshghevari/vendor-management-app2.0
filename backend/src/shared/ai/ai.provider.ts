/**
 * AI-assisted document extraction — the interface every concrete provider
 * (`GeminiProvider`, `OpenAiProvider`, and any future one) implements.
 * Feature modules depend on `AiProvider`/`resolveAiProvider()` from
 * `./index.ts`, never on a concrete provider class or SDK directly — see
 * `modules/quotations/ai-extraction.service.ts`, the only caller.
 */

export interface AiExtractionInput {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  /**
   * Plain-text fallback for formats a model can't consume as raw bytes
   * (.xlsx/.docx — see `quotation-parser.service.ts`, which produces this
   * for those two types). A provider with native multimodal support for
   * `mimeType` (Gemini reading a PDF/image directly, for example) can
   * ignore this and use `buffer` instead; a provider that can't — image-only
   * vision APIs, for instance — must fall back to this when present.
   */
  extractedText?: string;
}

/** One extracted value plus the model's own confidence in it (0-100) — see the feature brief's confidence-tier rules (`>=95` auto-accept, `80-94` highlight for review, `<80` require manual verification), applied by `AIExtractionService`, not here. */
export interface ExtractedField<T = string> {
  value: T;
  confidence: number;
}

export interface ExtractedQuotationItem {
  itemName: ExtractedField;
  specification: ExtractedField;
  quantity: ExtractedField<number>;
  unit: ExtractedField;
  unitPrice: ExtractedField<number>;
  discount: ExtractedField<number>;
  gst: ExtractedField<number>;
  subtotal: ExtractedField<number>;
}

/** The full structured shape an `AiProvider` must return for one uploaded quotation document — mirrors the field list in the feature brief exactly. */
export interface ExtractedQuotationData {
  quotationNumber: ExtractedField;
  quotationDate: ExtractedField;
  vendorName: ExtractedField;
  ownerName: ExtractedField;
  vendorAddress: ExtractedField;
  gstNumber: ExtractedField;
  panNumber: ExtractedField;
  contactPerson: ExtractedField;
  phone: ExtractedField;
  email: ExtractedField;
  currency: ExtractedField;
  items: ExtractedQuotationItem[];
  grandTotal: ExtractedField<number>;
  deliveryTime: ExtractedField;
  paymentTerms: ExtractedField;
  warranty: ExtractedField;
  remarks: ExtractedField;
}

export interface AiProvider {
  /** Lowercase identifier persisted on `QuotationAttachment.aiProvider` (e.g. `'gemini'`) — never a display label. */
  readonly name: string;
  extractQuotationData(input: AiExtractionInput): Promise<ExtractedQuotationData>;
}
