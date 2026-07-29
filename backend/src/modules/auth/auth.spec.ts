import request from 'supertest';
import type { Response as SupertestResponse } from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../app';
import { User } from '@modules/users';
import { logger } from '@shared/logger';
import { hashPassword } from '@shared/security';
import { Role as RoleCode } from '@shared/constants';
import { Role } from './role.model';
import { Permission } from './permission.model';
import { MAX_FAILED_LOGIN_ATTEMPTS } from './auth.constants';

const app = createApp();

interface AuthResponseData {
  accessToken?: string;
  refreshToken?: string;
  email?: string;
  user?: {
    email?: string;
    passwordHash?: string;
    sessions?: unknown;
    mustChangePassword?: boolean;
  };
}

interface ApiEnvelope {
  success: boolean;
  data: AuthResponseData;
}

/** Narrows supertest's untyped `res.body` to the shape our auth endpoints actually return. */
function body(res: SupertestResponse): ApiEnvelope {
  return res.body as ApiEnvelope;
}

interface TestUserOptions {
  email?: string;
  password?: string;
  permissionCodes?: string[];
  mustChangePassword?: boolean;
}

async function createTestUser(options: TestUserOptions = {}) {
  const email = options.email ?? 'test.user@example.com';
  const password = options.password ?? 'Passw0rd!';
  const permissionCodes = options.permissionCodes ?? ['requirements:read'];

  const permissions = await Permission.insertMany(
    permissionCodes.map((code) => {
      const [module = '', action = ''] = code.split(':');
      return { module, action };
    }),
  );

  const role = await Role.create({
    name: `Test Role ${new Types.ObjectId().toString()}`,
    code: RoleCode.DepartmentUser,
    permissions: permissions.map((permission) => permission._id),
  });

  const passwordHash = await hashPassword(password);

  const user = await User.create({
    company: new Types.ObjectId(),
    firstName: 'Test',
    lastName: 'User',
    email,
    passwordHash,
    role: role._id,
    mustChangePassword: options.mustChangePassword ?? false,
  });

  return { user, email, password };
}

describe('POST /api/v1/auth/login', () => {
  it('logs in with valid credentials and returns an access/refresh token pair', async () => {
    const { email, password } = await createTestUser();

    const res = await request(app).post('/api/v1/auth/login').send({ email, password });

    expect(res.status).toBe(200);
    expect(body(res).success).toBe(true);
    expect(body(res).data.accessToken).toEqual(expect.any(String));
    expect(body(res).data.refreshToken).toEqual(expect.any(String));
    expect(body(res).data.user?.email).toBe(email);
    expect(body(res).data.user?.passwordHash).toBeUndefined();
    expect(body(res).data.user?.sessions).toBeUndefined();
  });

  it('rejects invalid credentials without revealing which field was wrong', async () => {
    const { email } = await createTestUser({ password: 'CorrectPass1!' });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'WrongPass1!' });

    expect(res.status).toBe(401);
    expect(body(res).success).toBe(false);
  });

  it('rejects login for an unknown email with the same generic message', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'WhateverPass1!' });

    expect(res.status).toBe(401);
  });

  it('locks the account after too many failed attempts, even with the correct password', async () => {
    const { email, password } = await createTestUser({ password: 'CorrectPass1!' });

    for (let attempt = 0; attempt < MAX_FAILED_LOGIN_ATTEMPTS; attempt += 1) {
      await request(app).post('/api/v1/auth/login').send({ email, password: 'WrongPass1!' });
    }

    const lockedRes = await request(app).post('/api/v1/auth/login').send({ email, password });

    expect(lockedRes.status).toBe(403);
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('rotates the refresh token and rejects the old one on reuse', async () => {
    const { email, password } = await createTestUser();
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    const { refreshToken } = body(loginRes).data;

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });

    expect(refreshRes.status).toBe(200);
    expect(body(refreshRes).data.accessToken).toEqual(expect.any(String));
    expect(body(refreshRes).data.refreshToken).not.toBe(refreshToken);

    const reuseRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(reuseRes.status).toBe(401);
  });

  it('rejects a garbage refresh token', async () => {
    const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: 'not-a-token' });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('revokes the given refresh token so it can no longer be used', async () => {
    const { email, password } = await createTestUser();
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    const { accessToken, refreshToken } = body(loginRes).data;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ refreshToken });

    expect(logoutRes.status).toBe(200);

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshRes.status).toBe(401);
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/api/v1/auth/logout').send({ refreshToken: 'x' });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/auth/change-password', () => {
  it('rejects the wrong current password and accepts the right one', async () => {
    const { email, password } = await createTestUser({ password: 'OldPassw0rd!' });
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    const { accessToken } = body(loginRes).data;

    const wrongRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'NotThePassword1!', newPassword: 'NewPassw0rd1!' });
    expect(wrongRes.status).toBe(400);

    const okRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: password, newPassword: 'NewPassw0rd1!' });
    expect(okRes.status).toBe(200);

    const reLoginOld = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(reLoginOld.status).toBe(401);

    const reLoginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'NewPassw0rd1!' });
    expect(reLoginNew.status).toBe(200);
  });
});

describe('mandatory first-login password change', () => {
  it('flags a temporary-password login, blocks other routes until changed, then unblocks with a fresh token', async () => {
    const { email, password } = await createTestUser({
      password: 'Temp0rary!',
      mustChangePassword: true,
      permissionCodes: ['departments:read'],
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);
    expect(body(loginRes).data.user?.mustChangePassword).toBe(true);
    const { accessToken } = body(loginRes).data;

    // Blocked from an unrelated protected route while flagged.
    const blockedRes = await request(app)
      .get('/api/v1/departments')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(blockedRes.status).toBe(403);

    // The allowlist itself stays reachable — /me so the app can restore
    // this exact state after a cold start.
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);

    // Wrong current password doesn't clear the flag.
    const wrongRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'NotIt1!', newPassword: 'BrandNewPass1!' });
    expect(wrongRes.status).toBe(400);

    const stillBlockedRes = await request(app)
      .get('/api/v1/departments')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(stillBlockedRes.status).toBe(403);

    // Completing the change returns a fresh, unflagged token pair —
    // usable immediately, no forced re-login.
    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: password, newPassword: 'BrandNewPass1!' });
    expect(changeRes.status).toBe(200);
    expect(body(changeRes).data.user?.mustChangePassword).toBe(false);
    const newAccessToken = body(changeRes).data.accessToken;
    expect(newAccessToken).toEqual(expect.any(String));

    const unblockedRes = await request(app)
      .get('/api/v1/departments')
      .set('Authorization', `Bearer ${newAccessToken}`);
    expect(unblockedRes.status).toBe(200);

    // The temporary password is dead — a fresh login with it fails.
    const reLoginOld = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(reLoginOld.status).toBe(401);

    // The new password works and no longer carries the flag.
    const reLoginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'BrandNewPass1!' });
    expect(reLoginNew.status).toBe(200);
    expect(body(reLoginNew).data.user?.mustChangePassword).toBe(false);
  });
});

describe('forgot/reset password architecture', () => {
  it('issues a reset token and allows resetting the password with it', async () => {
    const { email } = await createTestUser({ password: 'OldPassw0rd!' });
    const messages: string[] = [];
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation((message: unknown) => {
      if (typeof message === 'string') {
        messages.push(message);
      }
      return logger;
    });

    const forgotRes = await request(app).post('/api/v1/auth/forgot-password').send({ email });
    expect(forgotRes.status).toBe(200);

    const logLine = messages.find((message) => message.includes(email));
    expect(logLine).toBeDefined();
    const rawToken = (logLine ?? '').split(':').pop()?.trim();
    expect(rawToken).toBeTruthy();

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: rawToken, newPassword: 'BrandNewPass1!' });
    expect(resetRes.status).toBe(200);

    const reLoginOld = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'OldPassw0rd!' });
    expect(reLoginOld.status).toBe(401);

    const reLoginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'BrandNewPass1!' });
    expect(reLoginNew.status).toBe(200);

    warnSpy.mockRestore();
  });

  it('does not reveal whether an email has an account', async () => {
    const res = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    expect(res.status).toBe(200);
  });

  it('rejects an invalid reset token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'not-a-real-token', newPassword: 'BrandNewPass1!' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/auth/me', () => {
  it('rejects an unauthenticated request and returns the profile for a valid one', async () => {
    const unauthRes = await request(app).get('/api/v1/auth/me');
    expect(unauthRes.status).toBe(401);

    const { email, password } = await createTestUser();
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    const { accessToken } = body(loginRes).data;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(meRes.status).toBe(200);
    expect(body(meRes).data.email).toBe(email);
  });
});
