import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '@shared/responses';

/** Registered after all routes: turns any unmatched route into a consistent 404 ApiError. */
export function notFoundMiddleware(req: Request, _res: Response, next: NextFunction): void {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}
