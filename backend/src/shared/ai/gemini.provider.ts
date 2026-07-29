import { GoogleGenerativeAI } from '@google/generative-ai';
import { logger } from '@shared/logger';
import type { AiExtractionInput, AiProvider, ExtractedQuotationData } from './ai.provider';
import { buildExtractionPrompt, parseExtractionResponse, safeJsonParse } from './extraction-schema';
import { withRetryAndTimeout } from './withRetry';

/**
 * Gemini's `generateContent` accepts a PDF or image directly as inline
 * base64 data (native multimodal document understanding — it reads scanned
 * PDFs and photos itself, no separate OCR step) — the one clear advantage
 * over `OpenAiProvider` below, which only accepts images. `.xlsx`/`.docx`
 * still go through `extractedText` from `quotation-parser.service.ts`
 * either way, since neither model reads that binary format directly.
 */
export class GeminiProvider implements AiProvider {
  readonly name = 'gemini';
  private readonly client: GoogleGenerativeAI;
  private readonly model: string;

  constructor(apiKey: string, model: string) {
    this.client = new GoogleGenerativeAI(apiKey);
    this.model = model;
  }

  async extractQuotationData(input: AiExtractionInput): Promise<ExtractedQuotationData> {
    const generativeModel = this.client.getGenerativeModel({
      model: this.model,
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
    });

    const isDirectlyReadable = input.mimeType === 'application/pdf' || input.mimeType.startsWith('image/');
    const parts = isDirectlyReadable
      ? [
          { text: buildExtractionPrompt() },
          { inlineData: { mimeType: input.mimeType, data: input.buffer.toString('base64') } },
        ]
      : [
          {
            text: `${buildExtractionPrompt()}\n\nDocument text (extracted from ${input.fileName}):\n\n${input.extractedText ?? ''}`,
          },
        ];

    try {
      const text = await withRetryAndTimeout(
        async () => {
          const result = await generativeModel.generateContent(parts);
          return result.response.text();
        },
        { providerName: 'Gemini' },
      );
      return parseExtractionResponse(safeJsonParse(text));
    } catch (error) {
      logger.error('Gemini quotation extraction failed', { fileName: input.fileName, error });
      throw error;
    }
  }
}
