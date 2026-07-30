import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { PurchaseOrdersService, type RequestMeta } from './purchase-orders.service';
import type {
  CancelPurchaseOrderInput,
  CreatePurchaseOrderFromQuotationInput,
  PurchaseOrderIdParam,
  PurchaseOrderListQuery,
  QuotationIdParam,
  SendPurchaseOrderInput,
  UpdatePurchaseOrderDraftInput,
} from './purchase-orders.validation';

/** Same extraction as `modules/requirements/requirements.controller.ts`'s own `requestMeta()`. */
function requestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

/**
 * Purchase Orders module — HTTP controllers.
 *
 * Thin translation from request to `PurchaseOrdersService` calls — no
 * business logic lives here.
 */
export class PurchaseOrdersController {
  private readonly purchaseOrdersService = new PurchaseOrdersService();

  checkEligibility = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { quotationId } = req.params as unknown as QuotationIdParam;
    const result = await this.purchaseOrdersService.checkEligibility(req.user.id, quotationId);
    res.status(200).json(new ApiResponse(200, result));
  };

  createFromQuotation = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { quotationId } = req.params as unknown as QuotationIdParam;
    const input = req.body as CreatePurchaseOrderFromQuotationInput;
    const result = await this.purchaseOrdersService.createFromQuotation(req.user.id, quotationId, input, requestMeta(req));
    res.status(201).json(new ApiResponse(201, result, 'Purchase order created'));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PurchaseOrderIdParam;
    const input = req.body as UpdatePurchaseOrderDraftInput;
    const result = await this.purchaseOrdersService.update(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Purchase order updated'));
  };

  submit = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PurchaseOrderIdParam;
    const result = await this.purchaseOrdersService.submit(req.user.id, id, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Purchase order submitted and locked'));
  };

  send = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PurchaseOrderIdParam;
    const input = req.body as SendPurchaseOrderInput;
    const result = await this.purchaseOrdersService.sendToVendor(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Purchase order sent to vendor'));
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PurchaseOrderIdParam;
    const input = req.body as CancelPurchaseOrderInput;
    const result = await this.purchaseOrdersService.cancel(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, result, 'Purchase order cancelled'));
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const query = req.query as unknown as PurchaseOrderListQuery;
    const result = await this.purchaseOrdersService.list(req.user.id, {
      page: query.page,
      limit: query.limit,
      status: query.status,
      department: query.department,
      vendor: query.vendor,
      requirement: query.requirement,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    res.status(200).json(new ApiResponse(200, result));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PurchaseOrderIdParam;
    const result = await this.purchaseOrdersService.getById(req.user.id, id);
    res.status(200).json(new ApiResponse(200, result));
  };

  getActivity = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as PurchaseOrderIdParam;
    const result = await this.purchaseOrdersService.getActivity(req.user.id, id);
    res.status(200).json(new ApiResponse(200, result));
  };
}
