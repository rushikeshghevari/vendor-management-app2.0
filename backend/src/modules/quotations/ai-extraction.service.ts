import { aiProvider, type ExtractedField, type ExtractedQuotationData } from '@shared/ai';
import { logger } from '@shared/logger';
import { QuotationParserService, type RawUploadedFile } from './quotation-parser.service';

export interface ExtractionResult {
  provider: string;
  data: ExtractedQuotationData;
  overallConfidence: number;
}

const TOP_LEVEL_FIELD_KEYS = [
  'quotationNumber',
  'quotationDate',
  'vendorName',
  'vendorAddress',
  'gstNumber',
  'panNumber',
  'contactPerson',
  'phone',
  'email',
  'currency',
  'grandTotal',
  'deliveryTime',
  'paymentTerms',
  'warranty',
  'remarks',
] as const;

const ITEM_FIELD_KEYS = [
  'itemName',
  'specification',
  'quantity',
  'unit',
  'unitPrice',
  'discount',
  'gst',
  'subtotal',
] as const;

function averageConfidence(data: ExtractedQuotationData): number {
  const fieldConfidences: number[] = TOP_LEVEL_FIELD_KEYS.map((key) => data[key].confidence);
  for (const item of data.items) {
    for (const key of ITEM_FIELD_KEYS) {
      fieldConfidences.push((item[key] as ExtractedField).confidence);
    }
  }
  if (fieldConfidences.length === 0) {
    return 0;
  }
  const sum = fieldConfidences.reduce((total, value) => total + value, 0);
  return Math.round(sum / fieldConfidences.length);
}

/**
 * The only module allowed to call `AiProvider` directly — every business
 * flow (`QuotationsService`/`AttachmentService`) reaches AI extraction
 * exclusively through this class, never a provider directly, mirroring
 * `NotificationsService`'s exclusive claim on `FirebaseService`. Never
 * mixed into the controller (per the feature brief) — `quotations.controller.ts`
 * only ever calls `AttachmentService`, which calls this.
 */
export class AIExtractionService {
  private readonly parser = new QuotationParserService();

  get isAvailable(): boolean {
    return aiProvider !== null;
  }

  /**
   * Runs extraction on every uploaded file independently (each is
   * genuinely a candidate "the whole quotation," not a fragment to stitch
   * together — see the doc comment below) and keeps the single result
   * with the highest average field confidence, rather than merging
   * field-by-field across documents. Field-level merging across
   * *different* files was deliberately avoided: two files' `items` arrays
   * describe potentially different line items with no reliable way to
   * know which one is authoritative — picking the more confident whole
   * extraction is a far safer default than silently interleaving two
   * documents' numbers.
   */
  async extract(files: RawUploadedFile[]): Promise<ExtractionResult> {
    if (!aiProvider) {
      throw new Error(
        'No AI provider is configured (set AI_PROVIDER + GEMINI_API_KEY or OPENAI_API_KEY)',
      );
    }
    if (files.length === 0) {
      throw new Error('No files to extract from');
    }

    const results = await Promise.all(
      files.map(async (file) => {
        try {
          const normalized = await this.parser.normalize(file);
          const data = await aiProvider!.extractQuotationData(normalized);
          return { data, overallConfidence: averageConfidence(data) };
        } catch (error) {
          logger.error('AI extraction failed for one file in a multi-file attachment', {
            fileName: file.fileName,
            error,
          });
          return null;
        }
      }),
    );

    const successful = results.filter((result): result is NonNullable<typeof result> => result !== null);
    if (successful.length === 0) {
      throw new Error('AI extraction failed for every uploaded file');
    }

    const best = successful.reduce((a, b) => (b.overallConfidence > a.overallConfidence ? b : a));

    return { provider: aiProvider.name, data: best.data, overallConfidence: best.overallConfidence };
  }
}
