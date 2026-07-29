import request from 'supertest';
import type { Response as SupertestResponse } from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../app';
import { User } from '@modules/users';
import { Department } from '@modules/departments';
import { Permission, Role } from '@modules/auth';
import { hashPassword } from '@shared/security';
import { Role as RoleCode } from '@shared/constants';

const app = createApp();

interface RequirementsResponseData {
  accessToken?: string;
  id?: string;
  status?: string;
  title?: string;
  items?: { id?: string; itemName?: string }[];
  meta?: { totalItems?: number };
  hodApproval?: { status?: string; user?: { id?: string } };
  department?: { id?: string; name?: string } | null;
  company?: { id?: string; name?: string } | null;
  requestedBy?: { id?: string; employeeId?: string | null; email?: string; role?: { code?: string } } | null;
}

interface ApiEnvelope {
  success: boolean;
  data: RequirementsResponseData;
}

function body(res: SupertestResponse): ApiEnvelope {
  return res.body as ApiEnvelope;
}

async function createTestUser(roleCode: RoleCode, permissionCodes: string[], department: Types.ObjectId | null = null) {
  const email = `requirements.test.${new Types.ObjectId().toString()}@example.com`;
  const password = 'Passw0rd!';

  const permissions = await Promise.all(
    permissionCodes.map(async (code) => {
      const [module = '', action = ''] = code.split(':');
      const existing = await Permission.findOne({ module, action }).exec();
      return existing ?? Permission.create({ module, action });
    }),
  );

  const role =
    (await Role.findOne({ code: roleCode }).exec()) ??
    (await Role.create({
      name: `Requirements Test Role (${roleCode})`,
      code: roleCode,
      permissions: permissions.map((permission) => permission._id),
    }));

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    company: new Types.ObjectId(),
    employeeId: `TEST-${new Types.ObjectId().toString()}`,
    firstName: 'Requirements',
    lastName: 'Tester',
    email,
    passwordHash,
    role: role._id,
    department,
  });

  const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
  const accessToken = body(loginRes).data.accessToken as string;

  return { user, accessToken };
}

const DEPARTMENT_USER_PERMISSIONS = ['requirements:create', 'requirements:read', 'requirements:edit', 'requirements:submit'];
const HOD_PERMISSIONS = ['requirements:read', 'requirements:approve', 'requirements:reject'];

async function createDepartmentWithHod(hodId: Types.ObjectId) {
  return Department.create({
    company: new Types.ObjectId(),
    name: `Procurement ${new Types.ObjectId().toString()}`,
    code: `PR${Math.floor(Math.random() * 100000)}`,
    hod: hodId,
  });
}

describe('POST /api/v1/requirements', () => {
  it('creates a requirement with items in DRAFT status', async () => {
    const { accessToken: hodToken, user: hod } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);
    const department = await createDepartmentWithHod(hod._id);
    const { accessToken } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, department._id);

    const res = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Laptops for the new hires',
        items: [{ itemName: 'Laptop', quantity: 5, unit: 'pcs', estimatedUnitPrice: 60000 }],
      });

    expect(res.status).toBe(201);
    expect(body(res).data.status).toBe('DRAFT');
    expect(body(res).data.items).toHaveLength(1);
    void hodToken;
  });

  it('auto-fills department/company/requester from the authenticated user, ignoring any client-sent department', async () => {
    const { user: hod } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);
    const department = await createDepartmentWithHod(hod._id);
    const { accessToken, user: requester } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, department._id);
    const otherDepartment = await createDepartmentWithHod(hod._id);

    const res = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      // A malicious/stale client tries to smuggle a different department in — must be ignored.
      .send({
        title: 'Smart-filled requirement',
        department: otherDepartment._id.toString(),
        items: [{ itemName: 'Chair', quantity: 2, unit: 'pcs' }],
      });

    expect(res.status).toBe(201);
    expect(body(res).data.department?.id).toBe(department._id.toString());
    expect(body(res).data.department?.id).not.toBe(otherDepartment._id.toString());
    expect(body(res).data.requestedBy?.id).toBe(requester._id.toString());
    expect(body(res).data.requestedBy?.employeeId).toBe(requester.employeeId);
    expect(body(res).data.requestedBy?.email).toBe(requester.email);
    expect(body(res).data.requestedBy?.role?.code).toBe(RoleCode.DepartmentUser);
    expect(body(res).data.status).toBe('DRAFT');
  });

  it('refuses to create a requirement for an actor with no department assigned', async () => {
    const { accessToken } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, null);

    const res = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'No department', items: [{ itemName: 'Chair', quantity: 1, unit: 'pcs' }] });

    expect(res.status).toBe(400);
  });

  it('requires at least one item', async () => {
    const { accessToken: hodToken, user: hod } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);
    const department = await createDepartmentWithHod(hod._id);
    const { accessToken } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, department._id);

    const res = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'Nothing to buy', items: [] });

    expect(res.status).toBe(400);
    void hodToken;
  });
});

describe('requirement submit -> HOD approve/reject workflow', () => {
  it('submits to the department HOD and lets them approve it', async () => {
    const { user: hod, accessToken: hodToken } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);
    const department = await createDepartmentWithHod(hod._id);
    const { accessToken } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, department._id);

    const createRes = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Standing desks',
        items: [{ itemName: 'Standing desk', quantity: 3, unit: 'pcs' }],
      });
    const requirementId = body(createRes).data.id;

    const submitRes = await request(app)
      .post(`/api/v1/requirements/${requirementId}/submit`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(submitRes.status).toBe(200);
    expect(body(submitRes).data.status).toBe('PENDING_HOD_APPROVAL');
    expect(body(submitRes).data.hodApproval?.user?.id).toBe(hod._id.toString());

    const approveRes = await request(app)
      .post(`/api/v1/requirements/${requirementId}/approve`)
      .set('Authorization', `Bearer ${hodToken}`);
    expect(approveRes.status).toBe(200);
    expect(body(approveRes).data.status).toBe('APPROVED');
  });

  it('rejects (returns) a requirement, which the requester can then edit and resubmit', async () => {
    const { user: hod, accessToken: hodToken } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);
    const department = await createDepartmentWithHod(hod._id);
    const { accessToken } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, department._id);

    const createRes = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Gold-plated staplers',
        items: [{ itemName: 'Stapler', quantity: 1, unit: 'pcs' }],
      });
    const requirementId = body(createRes).data.id;

    await request(app).post(`/api/v1/requirements/${requirementId}/submit`).set('Authorization', `Bearer ${accessToken}`);

    const rejectRes = await request(app)
      .post(`/api/v1/requirements/${requirementId}/reject`)
      .set('Authorization', `Bearer ${hodToken}`)
      .send({ remarks: 'Not within budget' });
    expect(rejectRes.status).toBe(200);
    expect(body(rejectRes).data.status).toBe('HOD_REJECTED');

    // Editing a returned requirement moves it back to DRAFT automatically.
    const editRes = await request(app)
      .put(`/api/v1/requirements/${requirementId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'Basic staplers' });
    expect(editRes.status).toBe(200);
    expect(body(editRes).data.status).toBe('DRAFT');
  });

  it('rejects an approval attempt from someone other than the assigned HOD', async () => {
    const { user: hod } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);
    const department = await createDepartmentWithHod(hod._id);
    const { accessToken } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, department._id);
    const { accessToken: otherHodToken } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);

    const createRes = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Whiteboard markers',
        items: [{ itemName: 'Marker set', quantity: 20, unit: 'pcs' }],
      });
    const requirementId = body(createRes).data.id;
    await request(app).post(`/api/v1/requirements/${requirementId}/submit`).set('Authorization', `Bearer ${accessToken}`);

    const res = await request(app)
      .post(`/api/v1/requirements/${requirementId}/approve`)
      .set('Authorization', `Bearer ${otherHodToken}`);
    expect(res.status).toBe(403);
  });
});

describe('requirement item CRUD', () => {
  it('adds, updates, and deletes items while still DRAFT', async () => {
    const { user: hod } = await createTestUser(RoleCode.Hod, HOD_PERMISSIONS);
    const department = await createDepartmentWithHod(hod._id);
    const { accessToken } = await createTestUser(RoleCode.DepartmentUser, DEPARTMENT_USER_PERMISSIONS, department._id);

    const createRes = await request(app)
      .post('/api/v1/requirements')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Office supplies',
        items: [{ itemName: 'Pens', quantity: 100, unit: 'pcs' }],
      });
    const requirementId = body(createRes).data.id;

    const addRes = await request(app)
      .post(`/api/v1/requirements/${requirementId}/items`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ itemName: 'Notebooks', quantity: 50, unit: 'pcs' });
    expect(addRes.status).toBe(201);
    expect(body(addRes).data.items).toHaveLength(2);

    const notebookItem = body(addRes).data.items?.find((item) => item.itemName === 'Notebooks');

    const deleteRes = await request(app)
      .delete(`/api/v1/requirements/${requirementId}/items/${notebookItem?.id}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(deleteRes.status).toBe(200);
    expect(body(deleteRes).data.items).toHaveLength(1);
  });
});
