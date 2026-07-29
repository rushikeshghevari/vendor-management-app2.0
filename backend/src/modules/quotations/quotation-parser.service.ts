import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import { ApiError } from '@shared/responses';
import { logger } from '@shared/logger';
import type { AiExtractionInput } from '@shared/ai';
import { DOCX_MIME_TYPE, XLSX_MIME_TYPE } from './quotations.constants';

export interface RawUploadedFile {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}

/**
 * Turns one raw uploaded file into whatever shape `AiProvider.extractQuotationData`
 * needs — the one place `.xlsx`/`.docx` binary gets converted into plain
 * text (neither Gemini nor OpenAI reads those formats directly). Images
 * pass through untouched (both providers read those natively). PDFs get
 * *both*: the raw buffer (`GeminiProvider` reads it natively, no OCR
 * needed) and a best-effort text layer via `pdf-parse` (what lets
 * `OpenAiProvider` — image-only otherwise — handle a text-based PDF
 * instead of throwing; see that provider's own doc comment). `pdf-parse`
 * only reads an embedded text layer, not a scanned image inside a PDF —
 * a scanned/photographed quotation saved as PDF still needs Gemini's
 * native document understanding; this failing silently for that case is
 * expected, not a bug, since `extractedText` staying `undefined` there
 * doesn't block Gemini at all.
 */
export class QuotationParserService {
  async normalize(file: RawUploadedFile): Promise<AiExtractionInput> {
    if (file.mimeType === XLSX_MIME_TYPE) {
      return { ...file, extractedText: this.parseXlsx(file.buffer) };
    }
    if (file.mimeType === DOCX_MIME_TYPE) {
      return { ...file, extractedText: await this.parseDocx(file.buffer) };
    }
    if (file.mimeType === 'application/pdf') {
      const extractedText = await this.tryParsePdfText(file.buffer, file.fileName);
      return extractedText ? { ...file, extractedText } : { ...file };
    }
    if (file.mimeType.startsWith('image/')) {
      return { ...file };
    }
    throw ApiError.badRequest(`Cannot prepare "${file.mimeType}" for AI extraction`);
  }

  /** `undefined` (not thrown) on failure — a PDF with no extractable text layer (a scan/photo) is a normal case, not an error; `GeminiProvider` doesn't need this at all, and `OpenAiProvider` degrades to its own explicit "cannot read this format" error rather than a confusing parser crash. */
  private async tryParsePdfText(buffer: Buffer, fileName: string): Promise<string | undefined> {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      const text = result.text.trim();
      return text.length > 0 ? text : undefined;
    } catch (error) {
      logger.warn('Could not extract a text layer from a PDF (likely a scan/photo) — Gemini can still read it natively', {
        fileName,
        error: error instanceof Error ? error.message : error,
      });
      return undefined;
    } finally {
      await parser.destroy();
    }
  }

  /** Every sheet, rendered as CSV text (cheap, readable-by-a-model, and preserves row/column structure well enough for a pricing table) — one workbook can hold several sheets, so each is labeled. */
  private parseXlsx(buffer: Buffer): string {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    return workbook.SheetNames.map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const csv = sheet ? XLSX.utils.sheet_to_csv(sheet) : '';
      return `--- Sheet: ${sheetName} ---\n${csv}`;
    }).join('\n\n');
  }

  private async parseDocx(buffer: Buffer): Promise<string> {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }
}
