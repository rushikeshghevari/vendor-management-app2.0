/**
 * PDF generation placeholder — not implemented yet. Will back documents
 * such as quotations, purchase orders, and invoices. Feature modules
 * should depend on `PdfGenerator`, never on a concrete PDF library.
 */
export interface PdfGenerator {
  generate(templateName: string, data: Record<string, unknown>): Promise<Buffer>;
}

/**
 * TODO: implement a concrete generator (e.g. Puppeteer/PDFKit) and wire
 * it here once document generation is required.
 */
export const pdfGenerator: PdfGenerator | null = null;
