import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { DepartmentsService } from './departments.service';
import type {
  CreateDepartmentInput,
  DepartmentIdParam,
  DepartmentListQuery,
  UpdateDepartmentInput,
  UpdateDepartmentStatusInput,
} from './departments.validation';

/**
 * Departments module — HTTP controllers.
 *
 * Translates requests into `DepartmentsService` calls and responds via
 * `shared/responses`. No business logic lives here — see
 * `departments.service.ts` for that.
 */
export class DepartmentsController {
  private readonly departmentsService = new DepartmentsService();

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const query = req.query as unknown as DepartmentListQuery;
    const result = await this.departmentsService.list(req.user.id, query);
    res.status(200).json(new ApiResponse(200, result));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as DepartmentIdParam;
    const department = await this.departmentsService.getById(req.user.id, id);
    res.status(200).json(new ApiResponse(200, department));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const input = req.body as CreateDepartmentInput;
    const department = await this.departmentsService.create(req.user.id, input);
    res.status(201).json(new ApiResponse(201, department, 'Department created successfully'));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as DepartmentIdParam;
    const input = req.body as UpdateDepartmentInput;
    const department = await this.departmentsService.update(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, department, 'Department updated successfully'));
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as DepartmentIdParam;
    const { status } = req.body as UpdateDepartmentStatusInput;
    const department = await this.departmentsService.updateStatus(req.user.id, id, status);
    res
      .status(200)
      .json(new ApiResponse(200, department, 'Department status updated successfully'));
  };
}
