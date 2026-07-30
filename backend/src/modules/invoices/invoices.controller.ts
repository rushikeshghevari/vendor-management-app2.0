import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { InvoicesService, type RequestMeta } from './invoices.service';
import type {
  CreateInvoiceInput,
  GrnIdParam,
  InvoiceIdParam,
  InvoiceListQuery,
  RejectInvoiceInput,
  VerifyInvoiceInput,
} from './invoices.validation';

/** Same extraction as `modules/grn/grn.controller.ts`'s own `requestMeta()`. */
function requestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

/**
 * Invoices module — HTTP controllers.
 *
 * Thin translation from request to `InvoicesService` calls — no business
 * logic lives here.
 */
export class InvoicesController {
  private readonly invoicesService = new InvoicesService();

  checkEligibility = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { grnId } = req.params as unknown as GrnIdParam;
    const result = await this.invoicesService.checkEligibility(req.user.id, grnId);
    res.status(200).json(new ApiResponse(200, result));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { grnId } = req.params as unknown as GrnIdParam;
    const input = req.body as CreateInvoiceInput;
    const result = await this.invoicesService.create(req.user.id, grnId, input, requestMeta(req));
    res.status(201).json(new ApiResponse(201, result, 'Invoice created as draft'));
  };

  submit = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as InvoiceIdParam;
    const result = await this.invoicesService.submit(req.user.id, id, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Invoice submitted for verification'));
  };

  verify = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as InvoiceIdParam;
    const input = req.body as VerifyInvoiceInput;
    const result = await this.invoicesService.verify(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Invoice verified'));
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as InvoiceIdParam;
    const input = req.body as RejectInvoiceInput;
    const result = await this.invoicesService.reject(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Invoice rejected'));
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const query = req.query as unknown as InvoiceListQuery;
    const result = await this.invoicesService.list(req.user.id, {
      page: query.page,
      limit: query.limit,
      status: query.status,
      purchaseOrder: query.purchaseOrder,
      vendor: query.vendor,
      department: query.department,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    res.status(200).json(new ApiResponse(200, result));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as InvoiceIdParam;
    const result = await this.invoicesService.getById(req.user.id, id);
    res.status(200).json(new ApiResponse(200, result));
  };

  getActivity = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as InvoiceIdParam;
    const result = await this.invoicesService.getActivity(req.user.id, id);
    res.status(200).json(new ApiResponse(200, result));
  };
}
