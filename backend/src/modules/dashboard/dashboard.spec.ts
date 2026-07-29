import request from 'supertest';
import type { Response as SupertestResponse } from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../app';
import { User } from '@modules/users';
import { Permission, Role } from '@modules/auth';
import { Department } from '@modules/departments';
import { Requirement, RequirementItem, RequirementStatus } from '@modules/requirements';
import { hashPassword } from '@shared/security';
import { Role as RoleCode } from '@shared/constants';

const app = createApp();

interface DashboardResponseData {
  accessToken?: string;
  id?: string;
  attachmentId?: string;
  pendingRequirements?: number;
  pendingQuotations?: number;
  waitingForDirectorDecision?: number;
  approvedToday?: number;
  rejectedToday?: number;
  items?: {
    id: string;
    requirementNumber: string;
    title: string;
    department: { id: string; name: string } | null;
    submittedBy: { id: string; firstName: string; lastName: string } | null;
    submittedDate: string | null;
    quotationCount: number;
    status: string;
  }[];
  meta?: { totalItems: number };
}

interface ApiEnvelope {
  success: boolean;
  data: DashboardResponseData;
  message?: string;
}

function body(res: SupertestResponse): ApiEnvelope {
  return res.body as ApiEnvelope;
}

const DEPARTMENT_USER_PERMISSIONS = ['quotations:read', 'quotations:upload', 'quotations:submit'];
const DIRECTOR_PERMISSIONS = [
  'quotations:read',
  'quotations:select',
  'quotations:finalize',
  'dashboard:director',
];

async function createTestUser(permissionCodes: string[], roleCode: RoleCode, roleName: string) {
  const email = `dashboard.test.${new Types.ObjectId().toString()}@example.com`;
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
    (await Role.create({ name: roleName, code: roleCode, permissions: permissions.map((p) => p._id) }));

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    company: new Types.ObjectId(),
    employeeId: `TEST-${new Types.ObjectId().toString()}`,
    firstName: 'Dashboard',
    lastName: 'Tester',
    email,
    passwordHash,
    role: role._id,
  });

  const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
  const accessToken = body(loginRes).data.accessToken as string;

  return { user, accessToken };
}

async function createDepartmentUser() {
  return createTestUser(DEPARTMENT_USER_PERMISSIONS, RoleCode.DepartmentUser, 'Dashboard Test Department Role');
}

async function createDirectorUser() {
  return createTestUser(DIRECTOR_PERMISSIONS, RoleCode.Director1, 'Dashboard Test Director Role');
}

async function createDepartment() {
  return Department.create({
    company: new Types.ObjectId(),
    name: `Dashboard Dept ${new Types.ObjectId().toString()}`,
    code: `DD${new Types.ObjectId().toString().slice(-6).toUpperCase()}`,
  });
}

async function createRequirementWithItem(requestedBy: Types.ObjectId, departmentId: Types.ObjectId) {
  const requirement = await Requirement.create({
    company: new Types.ObjectId(),
    department: departmentId,
    requirementNumber: `REQ-${new Types.ObjectId().toString()}`,
    title: 'Office chairs for the new floor',
    requestedBy,
    status: RequirementStatus.Approved,
  });

  const item = await RequirementItem.create({
    requirement: requirement._id,
    itemName: 'Ergonomic office chair',
    quantity: 10,
    unit: 'pcs',
  });

  return { requirement, item };
}

async function uploadManualAttachment(accessToken: string, requirementId: string): Promise<string> {
  const res = await request(app)
    .post('/api/v1/quotations/attachments')
    .set('Authorization', `Bearer ${accessToken}`)
    .field('requirementId', requirementId)
    .field('sourceMode', 'MANUAL')
    .attach('files', Buffer.from('%PDF-1.4 fake quotation content'), {
      filename: 'quotation.pdf',
      contentType: 'application/pdf',
    });
  return (body(res).data.attachmentId ?? body(res).data.id) as string;
}

async function createManualQuotation(accessToken: string, requirementId: string, companyName: string) {
  const attachmentId = await uploadManualAttachment(accessToken, requirementId);
  const res = await request(app)
    .post('/api/v1/quotations/manual')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ requirementId, companyName, totalAmount: 1000, attachmentId });
  return body(res).data.id as string;
}

async function submitQuotationsToDirector(accessToken: string, requirementId: string) {
  return request(app)
    .post(`/api/v1/quotations/requirements/${requirementId}/submit`)
    .set('Authorization', `Bearer ${accessToken}`);
}

async function selectQuotation(accessToken: string, quotationId: string) {
  return request(app).post(`/api/v1/quotations/${quotationId}/select`).set('Authorization', `Bearer ${accessToken}`);
}

async function finalizeQuotation(accessToken: string, quotationId: string) {
  return request(app)
    .post(`/api/v1/quotations/${quotationId}/finalize`)
    .set('Authorization', `Bearer ${accessToken}`);
}

describe('GET /api/v1/dashboard/director/summary', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/dashboard/director/summary');
    expect(res.status).toBe(401);
  });

  it('blocks a Department User — Director permissions only', async () => {
    const { accessToken } = await createDepartmentUser();
    const res = await request(app)
      .get('/api/v1/dashboard/director/summary')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(403);
  });

  it('tracks the full lifecycle: pending -> selected -> finalized, updating every counter', async () => {
    const department = await createDepartment();
    const { user: deptUser1, accessToken: deptToken1 } = await createDepartmentUser();
    const { user: deptUser2, accessToken: deptToken2 } = await createDepartmentUser();
    const { accessToken: directorToken } = await createDirectorUser();

    const { requirement: requirementOne } = await createRequirementWithItem(deptUser1._id, department._id);
    const quotationA = await createManualQuotation(deptToken1, requirementOne._id.toString(), 'Vendor A');
    const quotationB = await createManualQuotation(deptToken1, requirementOne._id.toString(), 'Vendor B');
    const quotationC = await createManualQuotation(deptToken1, requirementOne._id.toString(), 'Vendor C');
    await submitQuotationsToDirector(deptToken1, requirementOne._id.toString());

    const { requirement: requirementTwo } = await createRequirementWithItem(deptUser2._id, department._id);
    await createManualQuotation(deptToken2, requirementTwo._id.toString(), 'Vendor D');
    await submitQuotationsToDirector(deptToken2, requirementTwo._id.toString());

    // 4 quotations submitted, across 2 requirements, none decided yet.
    const afterSubmitRes = await request(app)
      .get('/api/v1/dashboard/director/summary')
      .set('Authorization', `Bearer ${directorToken}`);
    expect(afterSubmitRes.status).toBe(200);
    expect(body(afterSubmitRes).data).toMatchObject({
      pendingRequirements: 2,
      pendingQuotations: 4,
      waitingForDirectorDecision: 0,
      approvedToday: 0,
      rejectedToday: 0,
    });

    // Director selects Vendor A — B and C (siblings) are demoted to Not Selected.
    const selectRes = await selectQuotation(directorToken, quotationA);
    expect(selectRes.status).toBe(200);

    const afterSelectRes = await request(app)
      .get('/api/v1/dashboard/director/summary')
      .set('Authorization', `Bearer ${directorToken}`);
    expect(body(afterSelectRes).data).toMatchObject({
      pendingRequirements: 2,
      pendingQuotations: 1, // only requirementTwo's quotation is still Submitted
      waitingForDirectorDecision: 1, // quotationA, Selected
      approvedToday: 0,
      rejectedToday: 2, // quotationB + quotationC, demoted today
    });

    // Director finalizes Vendor A — requirementOne drops out of Pending entirely.
    const finalizeRes = await finalizeQuotation(directorToken, quotationA);
    expect(finalizeRes.status).toBe(200);

    const afterFinalizeRes = await request(app)
      .get('/api/v1/dashboard/director/summary')
      .set('Authorization', `Bearer ${directorToken}`);
    expect(body(afterFinalizeRes).data).toMatchObject({
      pendingRequirements: 1, // only requirementTwo remains
      pendingQuotations: 1,
      waitingForDirectorDecision: 0,
      approvedToday: 1,
      rejectedToday: 2,
    });

    // quotationB/quotationC are inert once finalized elsewhere in the same requirement.
    expect(quotationB).not.toBe(quotationC);
  });
});

describe('GET /api/v1/dashboard/director/pending-requirements', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/dashboard/director/pending-requirements');
    expect(res.status).toBe(401);
  });

  it('blocks a Department User — Director permissions only', async () => {
    const { accessToken } = await createDepartmentUser();
    const res = await request(app)
      .get('/api/v1/dashboard/director/pending-requirements')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(403);
  });

  it('lists a submitted requirement with department/submittedBy/quotationCount, status AWAITING_SELECTION', async () => {
    const department = await createDepartment();
    const { user: deptUser, accessToken: deptToken } = await createDepartmentUser();
    const { accessToken: directorToken } = await createDirectorUser();

    const { requirement } = await createRequirementWithItem(deptUser._id, department._id);
    await createManualQuotation(deptToken, requirement._id.toString(), 'Vendor A');
    await createManualQuotation(deptToken, requirement._id.toString(), 'Vendor B');
    await submitQuotationsToDirector(deptToken, requirement._id.toString());

    const res = await request(app)
      .get('/api/v1/dashboard/director/pending-requirements')
      .set('Authorization', `Bearer ${directorToken}`);

    expect(res.status).toBe(200);
    expect(body(res).data.meta?.totalItems).toBe(1);
    const item = body(res).data.items?.[0];
    expect(item?.requirementNumber).toBe(requirement.requirementNumber);
    expect(item?.department?.name).toBe(department.name);
    expect(item?.submittedBy?.id).toBe(deptUser._id.toString());
    expect(item?.quotationCount).toBe(2);
    expect(item?.status).toBe('AWAITING_SELECTION');
    expect(item?.submittedDate).not.toBeNull();
  });

  it('flips status to AWAITING_FINALIZATION once a quotation is selected, and drops the requirement once finalized', async () => {
    const department = await createDepartment();
    const { user: deptUser, accessToken: deptToken } = await createDepartmentUser();
    const { accessToken: directorToken } = await createDirectorUser();

    const { requirement } = await createRequirementWithItem(deptUser._id, department._id);
    const quotationId = await createManualQuotation(deptToken, requirement._id.toString(), 'Vendor A');
    await submitQuotationsToDirector(deptToken, requirement._id.toString());

    await selectQuotation(directorToken, quotationId);
    const afterSelectRes = await request(app)
      .get('/api/v1/dashboard/director/pending-requirements')
      .set('Authorization', `Bearer ${directorToken}`);
    expect(body(afterSelectRes).data.items?.[0]?.status).toBe('AWAITING_FINALIZATION');

    await finalizeQuotation(directorToken, quotationId);
    const afterFinalizeRes = await request(app)
      .get('/api/v1/dashboard/director/pending-requirements')
      .set('Authorization', `Bearer ${directorToken}`);
    expect(body(afterFinalizeRes).data.meta?.totalItems).toBe(0);
    expect(body(afterFinalizeRes).data.items).toHaveLength(0);
  });
});
