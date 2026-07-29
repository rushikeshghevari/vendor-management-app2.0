import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { RequirementsService, type RequestMeta } from './requirements.service';
import type {
  CreateRequirementInput,
  RejectRequirementInput,
  RequirementIdParam,
  RequirementItemInput,
  RequirementItemParam,
  RequirementListQuery,
  UpdateRequirementInput,
  UpdateRequirementItemInput,
} from './requirements.validation';

/** Same extraction as `modules/auth/auth.controller.ts`'s own `requestMeta()` — kept local rather than shared since it's just two header/property reads, not worth a cross-module dependency. */
function requestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

/**
 * Requirements module — HTTP controllers.
 */
export class RequirementsController {
  private readonly requirementsService = new RequirementsService();

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const query = req.query as unknown as RequirementListQuery;
    const filters = {
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: query.status,
      priority: query.priority,
      department: query.department,
      requestedBy: query.mine ? req.user.id : undefined,
      pendingApprovalFor: query.pendingMyApproval ? req.user.id : undefined,
    };
    const result = await this.requirementsService.list(filters);
    res.status(200).json(new ApiResponse(200, result));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as RequirementIdParam;
    const requirement = await this.requirementsService.getById(id);
    res.status(200).json(new ApiResponse(200, requirement));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const input = req.body as CreateRequirementInput;
    const requirement = await this.requirementsService.create(req.user.id, input, requestMeta(req));
    res.status(201).json(new ApiResponse(201, requirement, 'Requirement created successfully'));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as RequirementIdParam;
    const input = req.body as UpdateRequirementInput;
    const requirement = await this.requirementsService.update(req.user.id, id, input, requestMeta(req));
    res.status(200).json(new ApiResponse(200, requirement, 'Requirement updated successfully'));
  };

  addItem = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as RequirementIdParam;
    const input = req.body as RequirementItemInput;
    const requirement = await this.requirementsService.addItem(req.user.id, id, input);
    res.status(201).json(new ApiResponse(201, requirement, 'Item added successfully'));
  };

  updateItem = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id, itemId } = req.params as unknown as RequirementItemParam;
    const input = req.body as UpdateRequirementItemInput;
    const requirement = await this.requirementsService.updateItem(req.user.id, id, itemId, input);
    res.status(200).json(new ApiResponse(200, requirement, 'Item updated successfully'));
  };

  deleteItem = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id, itemId } = req.params as unknown as RequirementItemParam;
    const requirement = await this.requirementsService.deleteItem(req.user.id, id, itemId);
    res.status(200).json(new ApiResponse(200, requirement, 'Item removed successfully'));
  };

  submit = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as RequirementIdParam;
    const requirement = await this.requirementsService.submit(req.user.id, id, requestMeta(req));
    res.status(200).json(new ApiResponse(200, requirement, 'Requirement submitted for approval'));
  };

  approve = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as RequirementIdParam;
    const requirement = await this.requirementsService.approve(req.user.id, id, requestMeta(req));
    res.status(200).json(new ApiResponse(200, requirement, 'Requirement approved'));
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as RequirementIdParam;
    const { remarks } = req.body as RejectRequirementInput;
    const requirement = await this.requirementsService.reject(req.user.id, id, remarks, requestMeta(req));
    res.status(200).json(new ApiResponse(200, requirement, 'Requirement returned to the requester'));
  };
}
