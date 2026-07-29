import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { DashboardService } from './dashboard.service';
import type { PendingRequirementsQuery } from './dashboard.validation';

/**
 * Dashboard module — HTTP controllers.
 *
 * Thin translation from request to `DashboardService` calls — no
 * aggregation logic lives here.
 */
export class DashboardController {
  private readonly dashboardService = new DashboardService();

  getDirectorSummary = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const summary = await this.dashboardService.getDirectorSummary(req.user.id);
    res.status(200).json(new ApiResponse(200, summary));
  };

  getDirectorPendingRequirements = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const query = req.query as unknown as PendingRequirementsQuery;
    const result = await this.dashboardService.getDirectorPendingRequirements(req.user.id, {
      page: query.page,
      limit: query.limit,
    });
    res.status(200).json(new ApiResponse(200, result));
  };

  getDepartmentSummary = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const summary = await this.dashboardService.getDepartmentSummary(req.user.id);
    res.status(200).json(new ApiResponse(200, summary));
  };

  getAccountsSummary = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const summary = await this.dashboardService.getAccountsSummary();
    res.status(200).json(new ApiResponse(200, summary));
  };

  getApprovedQuotations = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const result = await this.dashboardService.getApprovedQuotations(req.user.id);
    res.status(200).json(new ApiResponse(200, result));
  };

  getRecentActivities = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const result = await this.dashboardService.getRecentActivities();
    res.status(200).json(new ApiResponse(200, result));
  };
}
