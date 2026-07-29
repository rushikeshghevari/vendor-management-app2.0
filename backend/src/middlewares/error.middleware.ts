import type { NextFunction, Request, Response } from 'express';
import { env } from '@config/env';
import { logger } from '@shared/logger';
import { ApiError } from '@shared/responses';

/**
 * Single point where every thrown error becomes an HTTP response. Must be
 * registered last, after all routes, in app.ts.
 */
export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const apiError =
    err instanceof ApiError
      ? err
      : new ApiError(500, err instanceof Error ? err.message : 'Internal Server Error');

  logger.error(apiError.message, {
    statusCode: apiError.statusCode,
    path: req.originalUrl,
    method: req.method,
    stack: apiError.stack,
  });

  res.status(apiError.statusCode).json({
    success: false,
    statusCode: apiError.statusCode,
    message: apiError.message,
    errors: apiError.errors,
    ...(env.NODE_ENV === 'development' ? { stack: apiError.stack } : {}),
  });
}
