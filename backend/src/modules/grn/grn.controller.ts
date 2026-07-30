import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { GrnService, type RequestMeta } from './grn.service';
import type {
  CreateGrnInput,
  GrnIdParam,
  GrnListQuery,
  PurchaseOrderIdParam,
  RejectGrnInput,
  VerifyGrnInput,
} from './grn.validation';

/** Same extraction as `modules/purchase-orders/purchase-orders.controller.ts`'s own `requestMeta()`. */
function requestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

/**
 * Grn module — HTTP controllers.
 *
 * Thin translation from request to `GrnService` calls — no business logic
 * lives here.
 */
export class GrnController {
  private readonly grnService = new GrnService();

  checkEligibility = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { purchaseOrderId } = req.params as unknown as PurchaseOrderIdParam;
    const result = await this.grnService.checkEligibility(req.user.id, purchaseOrderId);
    res.status(200).json(new ApiResponse(200, result));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { purchaseOrderId } = req.params as unknown as PurchaseOrderIdParam;
    const input = req.body as CreateGrnInput;
    const result = await this.grnService.create(req.user.id, purchaseOrderId, input, requestMeta(req));
    res.status(201).json(new ApiResponse(201, result, 'Goods receipt recorded'));
  };

  verify = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as GrnIdParam;
    const input = req.body as VerifyGrnInput;
    const result = await this.grnService.verify(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'GRN verified'));
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as GrnIdParam;
    const input = req.body as RejectGrnInput;
    const result = await this.grnService.reject(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'GRN rejected'));
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const query = req.query as unknown as GrnListQuery;
    const result = await this.grnService.list({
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
    const { id } = req.params as unknown as GrnIdParam;
    const result = await this.grnService.getById(req.user.id, id);
    res.status(200).json(new ApiResponse(200, result));
  };

  getActivity = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as GrnIdParam;
    const result = await this.grnService.getActivity(id);
    res.status(200).json(new ApiResponse(200, result));
  };
}
