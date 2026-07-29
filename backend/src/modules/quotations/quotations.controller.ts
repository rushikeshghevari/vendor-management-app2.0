import path from 'node:path';
import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { Role } from '@shared/constants';
import { QuotationsService } from './quotations.service';
import { ComparisonService } from './comparison.service';
import { QuotationStatus } from './quotations.model';
import type {
  AttachmentFileParam,
  AttachmentIdParam,
  ComparisonQuery,
  CreateManualQuotationInput,
  GenerateVendorLinkInput,
  LinkVendorInput,
  QuotationIdParam,
  QuotationListQuery,
  RejectQuotationInput,
  RequirementIdParam,
  SaveQuotationFromAttachmentInput,
  UpdateQuotationInput,
  UploadAttachmentInput,
} from './quotations.validation';

function requireFiles(req: Request): Express.Multer.File[] {
  const files = req.files;
  if (!files || !Array.isArray(files) || files.length === 0) {
    throw ApiError.badRequest('At least one file is required');
  }
  return files;
}

/**
 * Quotations module — HTTP controllers.
 *
 * Thin translation from request to `QuotationsService`/`ComparisonService`
 * calls — no AI/parsing/file logic lives here (per "Do NOT mix AI code
 * into controllers"), that's `AIExtractionService`/`QuotationParserService`/
 * `AttachmentService`, all called only from `QuotationsService`.
 */
export class QuotationsController {
  private readonly quotationsService = new QuotationsService();
  private readonly comparisonService = new ComparisonService();

  // ---- Attachments (upload / AI review) --------------------------------

  uploadAttachment = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const input = req.body as UploadAttachmentInput;
    const attachment = await this.quotationsService.uploadAttachment(req.user.id, input, requireFiles(req));
    res.status(201).json(new ApiResponse(201, attachment, 'Quotation document uploaded'));
  };

  getAttachment = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { attachmentId } = req.params as unknown as AttachmentIdParam;
    const attachment = await this.quotationsService.getAttachment(attachmentId);
    res.status(200).json(new ApiResponse(200, attachment));
  };

  addAttachmentFiles = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { attachmentId } = req.params as unknown as AttachmentIdParam;
    const attachment = await this.quotationsService.addAttachmentFiles(
      req.user.id,
      attachmentId,
      requireFiles(req),
    );
    res.status(200).json(new ApiResponse(200, attachment, 'File(s) added'));
  };

  deleteAttachmentFile = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { attachmentId, fileId } = req.params as unknown as AttachmentFileParam;
    const attachment = await this.quotationsService.deleteAttachmentFile(req.user.id, attachmentId, fileId);
    res.status(200).json(new ApiResponse(200, attachment, 'File deleted'));
  };

  downloadAttachmentFile = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { attachmentId, fileId } = req.params as unknown as AttachmentFileParam;
    const file = await this.quotationsService.getFileForDownload(attachmentId, fileId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.originalName)}"`);
    res.sendFile(path.resolve(file.filePath));
  };

  reextractAttachment = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { attachmentId } = req.params as unknown as AttachmentIdParam;
    const attachment = await this.quotationsService.reextractAttachment(attachmentId);
    res.status(200).json(new ApiResponse(200, attachment, 'AI extraction re-run'));
  };

  saveFromAttachment = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { attachmentId } = req.params as unknown as AttachmentIdParam;
    const input = req.body as SaveQuotationFromAttachmentInput;
    const quotation = await this.quotationsService.saveFromAttachment(req.user.id, attachmentId, input);
    res.status(201).json(new ApiResponse(201, quotation, 'Quotation saved'));
  };

  // ---- Manual entry -------------------------------------------------------

  createManual = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const input = req.body as CreateManualQuotationInput;
    const quotation = await this.quotationsService.createManual(req.user.id, input);
    res.status(201).json(new ApiResponse(201, quotation, 'Quotation saved'));
  };

  // ---- List / detail ------------------------------------------------------

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const query = req.query as unknown as QuotationListQuery;
    const result = await this.quotationsService.list({
      page: query.page,
      limit: query.limit,
      requirement: query.requirement,
      vendor: query.vendor,
      // Accounts owns only the post-finalization verification queue.  Do not
      // rely on the mobile tab for this restriction; a crafted query must
      // never expose pre-finalized quotations to that role.
      status: req.user.role === Role.AccountsDepartment ? QuotationStatus.Finalized : query.status,
      sortOrder: query.sortOrder,
    });
    res.status(200).json(new ApiResponse(200, result));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const quotation = await this.quotationsService.getById(id);
    res.status(200).json(new ApiResponse(200, quotation));
  };

  getActivity = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const activity = await this.quotationsService.getActivity(id);
    res.status(200).json(new ApiResponse(200, activity));
  };

  // ---- Approve / reject -----------------------------------------------

  approve = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const quotation = await this.quotationsService.approve(req.user.id, id);
    res.status(200).json(new ApiResponse(200, quotation, 'Quotation approved'));
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const input = req.body as RejectQuotationInput;
    const quotation = await this.quotationsService.reject(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, quotation, 'Quotation rejected'));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const input = req.body as UpdateQuotationInput;
    const quotation = await this.quotationsService.update(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, quotation, 'Quotation updated'));
  };

  // ---- Submit to Director -------------------------------------------------

  submitToDirector = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { requirementId } = req.params as unknown as RequirementIdParam;
    const result = await this.quotationsService.submitToDirector(req.user.id, requirementId);
    res.status(200).json(new ApiResponse(200, result, 'Quotations submitted to Director'));
  };

  // ---- Select / Finalize / vendor linking / portal link ------------------

  select = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const quotation = await this.quotationsService.select(req.user.id, id);
    res.status(200).json(new ApiResponse(200, quotation, 'Quotation selected'));
  };

  finalize = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const quotation = await this.quotationsService.finalize(req.user.id, id);
    res.status(200).json(new ApiResponse(200, quotation, 'Quotation finalized'));
  };

  linkVendor = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as QuotationIdParam;
    const input = req.body as LinkVendorInput;
    const quotation = await this.quotationsService.linkVendor(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, quotation, 'Vendor linked'));
  };

  generateVendorLink = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as QuotationIdParam;
    const input = req.body as GenerateVendorLinkInput;
    const result = await this.quotationsService.generateVendorLink(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, result, 'Secure vendor link generated'));
  };


  // ---- Comparison ----------------------------------------------------

  getComparison = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { requirementId } = req.params as unknown as RequirementIdParam;
    const query = req.query as unknown as ComparisonQuery;
    const comparison = await this.comparisonService.buildForRequirement(req.user.id, requirementId, query);
    res.status(200).json(new ApiResponse(200, comparison));
  };

  exportComparison = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { requirementId } = req.params as unknown as RequirementIdParam;
    const query = req.query as unknown as ComparisonQuery;
    const csv = await this.comparisonService.exportCsv(req.user.id, requirementId, query);

    res.status(200);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="comparison-${requirementId}.csv"`);
    res.send(csv);
  };
}
