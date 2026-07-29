import request from 'supertest';
import type { Response as SupertestResponse } from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../app';
import { User } from '@modules/users';
import { Permission, Role } from '@modules/auth';
import { hashPassword } from '@shared/security';
import { Role as RoleCode } from '@shared/constants';
import { NotificationsService } from './notifications.service';

const app = createApp();

interface NotificationsResponseData {
  accessToken?: string;
  id?: string;
  deviceId?: string;
  isActive?: boolean;
  isRead?: boolean;
  modifiedCount?: number;
  items?: { type: string }[];
  unreadCount?: number;
}

interface ApiEnvelope {
  success: boolean;
  data: NotificationsResponseData;
}

function body(res: SupertestResponse): ApiEnvelope {
  return res.body as ApiEnvelope;
}

async function createTestUser(permissionCodes: string[] = ['notifications:read']) {
  const email = `notif.test.${new Types.ObjectId().toString()}@example.com`;
  const password = 'Passw0rd!';

  // Find-or-create, not blind `insertMany`/`create` — this helper is
  // called multiple times per test (e.g. to create two distinct users),
  // and both `Permission.code` and `Role.code` are unique indexes, so a
  // second call with the same default `permissionCodes` must reuse the
  // first call's documents rather than colliding with them. `findOne` +
  // `create` (not `findOneAndUpdate`) so `Permission`'s own
  // `pre('validate')` hook (which derives `code` from `module`/`action`)
  // actually runs — query-style upserts bypass document middleware.
  const permissions = await Promise.all(
    permissionCodes.map(async (code) => {
      const [module = '', action = ''] = code.split(':');
      const existing = await Permission.findOne({ module, action }).exec();
      return existing ?? Permission.create({ module, action });
    }),
  );

  const role =
    (await Role.findOne({ code: RoleCode.DepartmentUser }).exec()) ??
    (await Role.create({
      name: 'Notifications Test Role',
      code: RoleCode.DepartmentUser,
      permissions: permissions.map((permission) => permission._id),
    }));

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    company: new Types.ObjectId(),
    // `employeeId` defaults to `null`, but its unique index is sparse-on-
    // absence, not sparse-on-null — an explicit `null` still counts as a
    // value, so two users created without one in the same test would
    // otherwise collide. A random one sidesteps that; real user creation
    // always goes through `UsersService.generateEmployeeId` instead.
    employeeId: `TEST-${new Types.ObjectId().toString()}`,
    firstName: 'Notif',
    lastName: 'Tester',
    email,
    passwordHash,
    role: role._id,
  });

  const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
  const accessToken = body(loginRes).data.accessToken as string;

  return { user, accessToken };
}

describe('POST /api/v1/notifications/register-device', () => {
  it('registers a device and re-registering the same deviceId upserts instead of duplicating', async () => {
    const { accessToken } = await createTestUser();

    const firstRes = await request(app)
      .post('/api/v1/notifications/register-device')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ fcmToken: 'token-A', platform: 'ANDROID', deviceId: 'device-1', appVersion: '1.0.0' });
    expect(firstRes.status).toBe(201);
    expect(body(firstRes).data.deviceId).toBe('device-1');
    expect(body(firstRes).data.isActive).toBe(true);

    const secondRes = await request(app)
      .post('/api/v1/notifications/register-device')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ fcmToken: 'token-A-refreshed', platform: 'ANDROID', deviceId: 'device-1' });
    expect(secondRes.status).toBe(201);
    expect(body(secondRes).data.id).toBe(body(firstRes).data.id);
  });

  it('requires authentication', async () => {
    const res = await request(app)
      .post('/api/v1/notifications/register-device')
      .send({ fcmToken: 'token-A', platform: 'ANDROID', deviceId: 'device-1' });
    expect(res.status).toBe(401);
  });

  it('rejects an unsupported platform', async () => {
    const { accessToken } = await createTestUser();
    const res = await request(app)
      .post('/api/v1/notifications/register-device')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ fcmToken: 'token-A', platform: 'WINDOWS', deviceId: 'device-1' });
    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/v1/notifications/unregister-device', () => {
  it('deactivates a registered device', async () => {
    const { accessToken } = await createTestUser();

    await request(app)
      .post('/api/v1/notifications/register-device')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ fcmToken: 'token-B', platform: 'ANDROID', deviceId: 'device-2' });

    const res = await request(app)
      .delete('/api/v1/notifications/unregister-device')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ deviceId: 'device-2' });
    expect(res.status).toBe(200);
  });

  it('404s for a device that was never registered', async () => {
    const { accessToken } = await createTestUser();
    const res = await request(app)
      .delete('/api/v1/notifications/unregister-device')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ deviceId: 'never-registered' });
    expect(res.status).toBe(404);
  });
});

describe('GET /api/v1/notifications', () => {
  it('lists only the caller\'s own notifications, newest first, with an unread count', async () => {
    const { user, accessToken } = await createTestUser();
    const notificationsService = new NotificationsService();

    await notificationsService.notifyPasswordChanged(user._id.toString());
    await notificationsService.notifyPasswordReset(user._id.toString());

    const res = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    const data = body(res).data;
    expect(data.items).toHaveLength(2);
    expect(data.items?.[0]?.type).toBe('PASSWORD_RESET'); // newest first
    expect(data.unreadCount).toBe(2);
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/notifications');
    expect(res.status).toBe(401);
  });
});

describe('PATCH /api/v1/notifications/:id/read', () => {
  it('marks a single notification as read and decrements the unread count', async () => {
    const { user, accessToken } = await createTestUser();
    const notificationsService = new NotificationsService();
    const created = await notificationsService.notifyPasswordChanged(user._id.toString());

    const readRes = await request(app)
      .patch(`/api/v1/notifications/${created.id}/read`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(readRes.status).toBe(200);
    expect(body(readRes).data.isRead).toBe(true);

    const listRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(body(listRes).data.unreadCount).toBe(0);
  });

  it('404s for another user\'s notification', async () => {
    const { user: owner } = await createTestUser();
    const { accessToken: otherToken } = await createTestUser();
    const notificationsService = new NotificationsService();
    const created = await notificationsService.notifyPasswordChanged(owner._id.toString());

    const res = await request(app)
      .patch(`/api/v1/notifications/${created.id}/read`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/v1/notifications/read-all', () => {
  it('marks every unread notification for the caller as read', async () => {
    const { user, accessToken } = await createTestUser();
    const notificationsService = new NotificationsService();
    await notificationsService.notifyPasswordChanged(user._id.toString());
    await notificationsService.notifyPasswordReset(user._id.toString());

    const res = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(body(res).data.modifiedCount).toBe(2);

    const listRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(body(listRes).data.unreadCount).toBe(0);
  });
});

describe('NotificationsService.notify (Firebase not configured in tests)', () => {
  it('still saves the in-app record and never throws when no provider is configured', async () => {
    const { user } = await createTestUser();
    const notificationsService = new NotificationsService();

    const result = await notificationsService.notifyUserCreated(user._id.toString(), 'EMP0001');

    expect(result.title).toBe('Welcome to Vendor Management');
    expect(result.body).toContain('EMP0001');
    expect(result.sentAt).not.toBeNull();
  });
});
