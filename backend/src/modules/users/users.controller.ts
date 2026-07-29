import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { UsersService } from './users.service';
import type {
  CreateUserInput,
  UpdateUserInput,
  UpdateUserStatusInput,
  UserIdParam,
  UserListQuery,
} from './users.validation';

/**
 * Users module — HTTP controllers.
 *
 * Translates requests into `UsersService` calls and responds via
 * `shared/responses`. No business logic lives here — see
 * `users.service.ts` for that.
 */
export class UsersController {
  private readonly usersService = new UsersService();

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const query = req.query as unknown as UserListQuery;
    const result = await this.usersService.list(req.user.id, query);
    res.status(200).json(new ApiResponse(200, result));
  };

  listRoles = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const roles = await this.usersService.listRoles();
    res.status(200).json(new ApiResponse(200, roles));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as UserIdParam;
    const user = await this.usersService.getById(req.user.id, id);
    res.status(200).json(new ApiResponse(200, user));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const input = req.body as CreateUserInput;
    const result = await this.usersService.create(req.user.id, input);
    res.status(201).json(new ApiResponse(201, result, 'User created successfully'));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as UserIdParam;
    const input = req.body as UpdateUserInput;
    const user = await this.usersService.update(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, user, 'User updated successfully'));
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as UserIdParam;
    const { status } = req.body as UpdateUserStatusInput;
    const user = await this.usersService.updateStatus(req.user.id, id, status);
    res.status(200).json(new ApiResponse(200, user, 'User status updated successfully'));
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { id } = req.params as unknown as UserIdParam;
    const result = await this.usersService.resetPassword(req.user.id, id);
    res.status(200).json(new ApiResponse(200, result, 'Password reset successfully'));
  };
}
