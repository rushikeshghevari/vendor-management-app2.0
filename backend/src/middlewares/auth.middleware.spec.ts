import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '@config/env';
import type { ApiError } from '@shared/responses';
import { Role } from '@shared/constants';
import { createNextSpy } from '../tests/testUtils';
import { requireAuth } from './auth.middleware';

function mockReq(authorization?: string, originalUrl = '/api/v1/departments'): Request {
  return { headers: { authorization }, originalUrl } as unknown as Request;
}

describe('requireAuth', () => {
  it('rejects a request with no Authorization header', () => {
    const { next, calls } = createNextSpy();
    requireAuth(mockReq(undefined), {} as Response, next);
    expect((calls[0] as ApiError).statusCode).toBe(401);
  });

  it('rejects a malformed Authorization header', () => {
    const { next, calls } = createNextSpy();
    requireAuth(mockReq('NotBearer abc'), {} as Response, next);
    expect((calls[0] as ApiError).statusCode).toBe(401);
  });

  it('rejects an invalid/expired token', () => {
    const { next, calls } = createNextSpy();
    requireAuth(mockReq('Bearer not-a-real-token'), {} as Response, next);
    expect((calls[0] as ApiError).statusCode).toBe(401);
  });

  it('accepts a valid token and attaches the decoded identity to req.user', () => {
    const token = jwt.sign(
      { id: 'user-1', role: Role.Hod, permissions: ['requirements:read'] },
      env.JWT_SECRET,
      { expiresIn: '5m' },
    );
    const req = mockReq(`Bearer ${token}`);
    const { next, calls } = createNextSpy();

    requireAuth(req, {} as Response, next);

    expect(calls).toEqual([undefined]);
    expect(req.user).toMatchObject({ id: 'user-1', role: Role.Hod, permissions: ['requirements:read'] });
  });

  it('blocks a mustChangePassword token from an unrelated route', () => {
    const token = jwt.sign(
      { id: 'user-1', role: Role.Hod, permissions: [], mustChangePassword: true },
      env.JWT_SECRET,
      { expiresIn: '5m' },
    );
    const req = mockReq(`Bearer ${token}`, '/api/v1/departments');
    const { next, calls } = createNextSpy();

    requireAuth(req, {} as Response, next);

    expect((calls[0] as ApiError).statusCode).toBe(403);
    expect(req.user).toBeUndefined();
  });

  it.each(['/api/v1/auth/change-password', '/api/v1/auth/logout', '/api/v1/auth/me'])(
    'still allows a mustChangePassword token through to %s',
    (path) => {
      const token = jwt.sign(
        { id: 'user-1', role: Role.Hod, permissions: [], mustChangePassword: true },
        env.JWT_SECRET,
        { expiresIn: '5m' },
      );
      const req = mockReq(`Bearer ${token}`, path);
      const { next, calls } = createNextSpy();

      requireAuth(req, {} as Response, next);

      expect(calls).toEqual([undefined]);
      expect(req.user).toMatchObject({ id: 'user-1', mustChangePassword: true });
    },
  );
});
