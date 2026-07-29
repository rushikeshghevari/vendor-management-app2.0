import OpenAI from 'openai';
import { logger } from '@shared/logger';
import type { AiExtractionInput, AiProvider, ExtractedQuotationData } from './ai.provider';
import { buildExtractionPrompt, parseExtractionResponse, safeJsonParse } from './extraction-schema';
import { withRetryAndTimeout } from './withRetry';

/**
 * Unlike `GeminiProvider`, the OpenAI chat-completions vision API only
 * accepts images (`image_url`) — no raw PDF bytes. A PDF here relies on
 * `extractedText` (`quotation-parser.service.ts`'s best-effort `pdf-parse`
 * text layer) — present for a normal text-based PDF, `undefined` for a
 * scanned/photographed one with no embedded text. In the latter case this
 * throws rather than silently sending nothing useful to the model; that
 * document still extracts fine under `GeminiProvider`, which reads the
 * image content natively.
 */
export class OpenAiProvider implements AiProvider {
  readonly name = 'openai';
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(apiKey: string, model: string) {
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async extractQuotationData(input: AiExtractionInput): Promise<ExtractedQuotationData> {
    const isImage = input.mimeType.startsWith('image/');
    if (!isImage && !input.extractedText) {
      throw new Error(
        `OpenAI provider cannot read "${input.mimeType}" directly and no extracted text was supplied for "${input.fileName}"`,
      );
    }

    const content: Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    > = isImage
      ? [
          { type: 'text', text: buildExtractionPrompt() },
          {
            type: 'image_url',
            image_url: { url: `data:${input.mimeType};base64,${input.buffer.toString('base64')}` },
          },
        ]
      : [
          {
            type: 'text',
            text: `${buildExtractionPrompt()}\n\nDocument text (extracted from ${input.fileName}):\n\n${input.extractedText ?? ''}`,
          },
        ];

    try {
      const text = await withRetryAndTimeout(
        async () => {
          const response = await this.client.chat.completions.create({
            model: this.model,
            temperature: 0.1,
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content }],
          });
          return response.choices[0]?.message.content ?? '{}';
        },
        { providerName: 'OpenAI' },
      );
      return parseExtractionResponse(safeJsonParse(text));
    } catch (error) {
      logger.error('OpenAI quotation extraction failed', { fileName: input.fileName, error });
      throw error;
    }
  }
}
