import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from '@shared/responses';

export interface RequestSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates `req.body` / `req.query` / `req.params` against the Zod
 * schemas declared in a module's `validation` file, before the request
 * reaches the controller. Replaces each section with the parsed
 * (coerced/defaulted) value on success.
 *
 * `req.query` needs special handling as of Express 5: it's now a
 * getter that re-parses `req.url` on every access (see
 * `express/lib/request.js`'s `defineGetter(req, 'query', ...)`), not a
 * plain mutable property the way `req.params` still is — `Object.assign`
 * into it silently mutates a throwaway object and every later `req.query`
 * read (in every controller) would see the raw, un-coerced, un-defaulted
 * strings instead of what Zod actually parsed. `Object.defineProperty`
 * replaces the getter with the parsed value for the rest of this request.
 */
export function validate(schemas: RequestSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query);
        Object.defineProperty(req, 'query', {
          value: parsedQuery,
          configurable: true,
          enumerable: true,
          writable: true,
        });
      }
      if (schemas.params) {
        Object.assign(req.params, schemas.params.parse(req.params));
      }
      next();
    } catch (error) {
      next(ApiError.badRequest('Validation failed', [error]));
    }
  };
}
