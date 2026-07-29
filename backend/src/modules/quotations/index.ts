export { default as quotationsRouter } from './quotations.routes';
export { QuotationsController } from './quotations.controller';
export { QuotationsService } from './quotations.service';
export { AttachmentService } from './attachment.service';
export { AIExtractionService } from './ai-extraction.service';
export { QuotationParserService } from './quotation-parser.service';
export { ComparisonService } from './comparison.service';

export { Quotation, QuotationStatus, ApprovalRoute } from './quotations.model';
export type { IQuotation, IApprovalMatrixSnapshot, IQuotationApprovals } from './quotations.model';
export { QuotationItem } from './quotation-item.model';
export type { IQuotationItem } from './quotation-item.model';
export { QuotationComparison } from './quotation-comparison.model';
export type { IQuotationComparison, ICriterion, IScoreEntry } from './quotation-comparison.model';
export { QuotationAttachment, AttachmentSourceMode, AiExtractionStatus } from './quotation-attachment.model';
export type { IQuotationAttachment, IQuotationFile } from './quotation-attachment.model';
