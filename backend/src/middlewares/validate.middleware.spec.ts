import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ApiError } from '@shared/responses';
import { paginationQuerySchema } from '@shared/validators';
import { createNextSpy } from '../tests/testUtils';
import { validate } from './validate.middleware';

function mockReq(overrides: { query?: unknown; params?: unknown; body?: unknown } = {}): Request {
  return { query: {}, params: {}, body: {}, ...overrides } as unknown as Request;
}

describe('validate — query', () => {
  /**
   * Express 5's `req.query` is a getter that re-parses `req.url` on every
   * access (see `express/lib/request.js`'s `defineGetter(req, 'query', ...)`),
   * not a plain mutable property the way it was in Express 4. A naive
   * `Object.assign(req.query, parsed)` silently mutates a throwaway object —
   * every later `req.query` read (in the controller) would see the raw,
   * un-coerced, un-defaulted request instead of what Zod actually parsed.
   * This is exactly the bug that made the Director Dashboard's
   * `GET /dashboard/director/pending-requirements` return `meta.totalPages:
   * null` and no `page`/`limit` whenever the client sent no query string at
   * all — `getSkip`/`buildPaginationMeta` received `undefined` instead of
   * the schema's declared defaults.
   */
  it('applies Zod defaults onto req.query even when the request sent no query string at all', () => {
    const req = mockReq({ query: {} });
    const { next, calls } = createNextSpy();

    validate({ query: paginationQuerySchema })(req, {} as Response, next);

    expect(calls).toEqual([undefined]);
    expect(req.query).toEqual({ page: 1, limit: 20, sortOrder: 'desc' });
  });

  it('coerces string query values to their Zod-declared types, not leaving them as raw strings', () => {
    const schema = z.object({ page: z.coerce.number().int().positive().default(1) });
    const req = mockReq({ query: { page: '3' } });
    const { next, calls } = createNextSpy();

    validate({ query: schema })(req, {} as Response, next);

    expect(calls).toEqual([undefined]);
    expect(req.query).toEqual({ page: 3 });
    expect(typeof (req.query as unknown as { page: unknown }).page).toBe('number');
  });

  it('rejects an invalid query with a 400 ApiError', () => {
    const schema = z.object({ page: z.coerce.number().int().positive() });
    const req = mockReq({ query: {} });
    const { next, calls } = createNextSpy();

    validate({ query: schema })(req, {} as Response, next);

    expect((calls[0] as ApiError).statusCode).toBe(400);
  });
});

describe('validate — body', () => {
  it('replaces req.body with the parsed value', () => {
    const schema = z.object({ name: z.string().trim() });
    const req = mockReq({ body: { name: '  Acme  ' } });
    const { next, calls } = createNextSpy();

    validate({ body: schema })(req, {} as Response, next);

    expect(calls).toEqual([undefined]);
    expect(req.body).toEqual({ name: 'Acme' });
  });
});

describe('validate — params', () => {
  it('merges the parsed value onto req.params', () => {
    const schema = z.object({ id: z.string() });
    const req = mockReq({ params: { id: 'abc' } });
    const { next, calls } = createNextSpy();

    validate({ params: schema })(req, {} as Response, next);

    expect(calls).toEqual([undefined]);
    expect(req.params).toEqual({ id: 'abc' });
  });
});
