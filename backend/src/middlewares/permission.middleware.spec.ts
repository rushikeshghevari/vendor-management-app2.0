import type { Request, Response } from 'express';
import type { ApiError } from '@shared/responses';
import { Role } from '@shared/constants';
import type { AuthenticatedUser } from '@app-types/index';
import { createNextSpy } from '../tests/testUtils';
import { requireAllPermissions, requireAnyPermission, requirePermission } from './permission.middleware';

function mockReq(user?: AuthenticatedUser): Request {
  return { user } as unknown as Request;
}

const user: AuthenticatedUser = {
  id: 'user-1',
  role: Role.Hod,
  permissions: ['requirements:read', 'requirements:create'],
  mustChangePassword: false,
};

describe('requirePermission', () => {
  it('rejects an unauthenticated request with 401', () => {
    const { next, calls } = createNextSpy();
    requirePermission('requirements:read')(mockReq(undefined), {} as Response, next);
    expect((calls[0] as ApiError).statusCode).toBe(401);
  });

  it('allows a user who has the permission', () => {
    const { next, calls } = createNextSpy();
    requirePermission('requirements:read')(mockReq(user), {} as Response, next);
    expect(calls).toEqual([undefined]);
  });

  it('blocks a user missing the permission, with 403', () => {
    const { next, calls } = createNextSpy();
    requirePermission('requirements:approve')(mockReq(user), {} as Response, next);
    expect((calls[0] as ApiError).statusCode).toBe(403);
  });
});

describe('requireAnyPermission', () => {
  it('allows a user who has at least one of the listed permissions', () => {
    const { next, calls } = createNextSpy();
    requireAnyPermission('requirements:approve', 'requirements:read')(mockReq(user), {} as Response, next);
    expect(calls).toEqual([undefined]);
  });

  it('blocks a user who has none of the listed permissions', () => {
    const { next, calls } = createNextSpy();
    requireAnyPermission('requirements:approve', 'requirements:reject')(
      mockReq(user),
      {} as Response,
      next,
    );
    expect((calls[0] as ApiError).statusCode).toBe(403);
  });
});

describe('requireAllPermissions', () => {
  it('allows a user who has every listed permission', () => {
    const { next, calls } = createNextSpy();
    requireAllPermissions('requirements:read', 'requirements:create')(
      mockReq(user),
      {} as Response,
      next,
    );
    expect(calls).toEqual([undefined]);
  });

  it('blocks a user missing even one listed permission', () => {
    const { next, calls } = createNextSpy();
    requireAllPermissions('requirements:read', 'requirements:approve')(
      mockReq(user),
      {} as Response,
      next,
    );
    expect((calls[0] as ApiError).statusCode).toBe(403);
  });
});
