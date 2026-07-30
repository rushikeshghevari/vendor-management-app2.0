import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { PaymentsService, type RequestMeta } from './payments.service';
import type { CreatePaymentInput, InvoiceIdParam, PaymentIdParam, PaymentListQuery } from './payments.validation';

/** Same extraction as `modules/invoices/invoices.controller.ts`'s own `requestMeta()`. */
function requestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

function requestFiles(req: Request): Express.Multer.File[] {
  const files = req.files;
  if (!files || !Array.isArray(files)) {
    return [];
  }
  return files;
}

/**
 * Payments module — HTTP controllers.
 *
 * Thin translation from request to `PaymentsService` calls — no business
 * logic lives here.
 */
export class PaymentsController {
  private readonly paymentsService = new PaymentsService();

  checkEligibility = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { invoiceId } = req.params as unknown as InvoiceIdParam;
    const result = await this.paymentsService.checkEligibility(req.user.id, invoiceId);
    res.status(200).json(new ApiResponse(200, result));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { invoiceId } = req.params as unknown as InvoiceIdParam;
    const input = req.body as CreatePaymentInput;
    const result = await this.paymentsService.create(req.user.id, invoiceId, input, requestFiles(req), requestMeta(req));
    res.status(201).json(new ApiResponse(201, result, 'Payment recorded'));
  };

  release = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PaymentIdParam;
    const result = await this.paymentsService.release(req.user.id, id, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Payment released'));
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const query = req.query as unknown as PaymentListQuery;
    const result = await this.paymentsService.list({
      page: query.page,
      limit: query.limit,
      status: query.status,
      purchaseOrder: query.purchaseOrder,
      vendor: query.vendor,
      invoice: query.invoice,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    res.status(200).json(new ApiResponse(200, result));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PaymentIdParam;
    const result = await this.paymentsService.getById(req.user.id, id);
    res.status(200).json(new ApiResponse(200, result));
  };

  getActivity = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PaymentIdParam;
    const result = await this.paymentsService.getActivity(id);
    res.status(200).json(new ApiResponse(200, result));
  };
}
