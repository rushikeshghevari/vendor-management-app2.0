import type { Request, Response } from 'express';
import type { ApiError } from '@shared/responses';
import { Role } from '@shared/constants';
import type { AuthenticatedUser } from '@app-types/index';
import { createNextSpy } from '../tests/testUtils';
import { requireRole } from './role.middleware';

function mockReq(user?: AuthenticatedUser): Request {
  return { user } as unknown as Request;
}

const user: AuthenticatedUser = {
  id: 'user-1',
  role: Role.Hod,
  permissions: [],
  mustChangePassword: false,
};

describe('requireRole', () => {
  it('rejects an unauthenticated request', () => {
    const { next, calls } = createNextSpy();
    requireRole(Role.Hod)(mockReq(undefined), {} as Response, next);
    expect((calls[0] as ApiError).statusCode).toBe(401);
  });

  it('allows a user whose role is in the allowed list', () => {
    const { next, calls } = createNextSpy();
    requireRole(Role.Hod, Role.Ceo)(mockReq(user), {} as Response, next);
    expect(calls).toEqual([undefined]);
  });

  it('blocks a user whose role is not in the allowed list, with 403', () => {
    const { next, calls } = createNextSpy();
    requireRole(Role.Ceo)(mockReq(user), {} as Response, next);
    expect((calls[0] as ApiError).statusCode).toBe(403);
  });
});
