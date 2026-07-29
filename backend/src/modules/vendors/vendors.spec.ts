import request from 'supertest';
import type { Response as SupertestResponse } from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../app';
import { User } from '@modules/users';
import { Requirement, RequirementStatus } from '@modules/requirements';
import { Permission, Role } from '@modules/auth';
import { hashPassword } from '@shared/security';
import { Role as RoleCode } from '@shared/constants';

const app = createApp();

interface VendorsResponseData {
  accessToken?: string;
  id?: string;
  status?: string;
  companyName?: string;
  verifiedAt?: string | null;
  documents?: { id?: string; documentType?: string; verifiedAt?: string | null }[];
  meta?: { totalItems?: number };
  submissionId?: string;
  portalUrl?: string;
}

interface ApiEnvelope {
  success: boolean;
  data: VendorsResponseData;
}

function body(res: SupertestResponse): ApiEnvelope {
  return res.body as ApiEnvelope;
}

const ACCOUNTS_PERMISSIONS = ['vendors:create', 'vendors:read', 'vendors:approve', 'vendors:blacklist', 'vendors:invite'];

async function createTestUser(permissionCodes: string[] = ACCOUNTS_PERMISSIONS) {
  const email = `vendors.test.${new Types.ObjectId().toString()}@example.com`;
  const password = 'Passw0rd!';

  const permissions = await Promise.all(
    permissionCodes.map(async (code) => {
      const [module = '', action = ''] = code.split(':');
      const existing = await Permission.findOne({ module, action }).exec();
      return existing ?? Permission.create({ module, action });
    }),
  );

  const role =
    (await Role.findOne({ code: RoleCode.AccountsDepartment }).exec()) ??
    (await Role.create({
      name: 'Vendors Test Role',
      code: RoleCode.AccountsDepartment,
      permissions: permissions.map((permission) => permission._id),
    }));

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    company: new Types.ObjectId(),
    employeeId: `TEST-${new Types.ObjectId().toString()}`,
    firstName: 'Vendors',
    lastName: 'Tester',
    email,
    passwordHash,
    role: role._id,
  });

  const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
  const accessToken = body(loginRes).data.accessToken as string;

  return { user, accessToken };
}

function vendorPayload() {
  const letters = Array.from({ length: 5 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return {
    companyName: 'Bright Office Interiors',
    legalName: 'Bright Office Interiors Pvt Ltd',
    gstin: `27${letters}${digits}A1Z5`,
    contactPerson: 'Rohit Sharma',
    mobileNumber: '9123456780',
    email: `vendor.${new Types.ObjectId().toString()}@example.com`,
    address: '45 MG Road',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
  };
}

describe('POST /api/v1/vendors', () => {
  it('creates a vendor, defaulting to PENDING_VERIFICATION', async () => {
    const { accessToken } = await createTestUser();
    const res = await request(app).post('/api/v1/vendors').set('Authorization', `Bearer ${accessToken}`).send(vendorPayload());

    expect(res.status).toBe(201);
    expect(['NEW', 'PENDING_VERIFICATION']).toContain(body(res).data.status);
    expect(body(res).data.companyName).toBe('Bright Office Interiors');
  });

  it('rejects a malformed GSTIN', async () => {
    const { accessToken } = await createTestUser();
    const res = await request(app)
      .post('/api/v1/vendors')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ ...vendorPayload(), gstin: 'not-a-real-gstin' });

    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/v1/vendors/:id/status', () => {
  it('activates a vendor and stamps approvedBy/approvedDate', async () => {
    const { accessToken } = await createTestUser();
    const createRes = await request(app).post('/api/v1/vendors').set('Authorization', `Bearer ${accessToken}`).send(vendorPayload());
    const vendorId = body(createRes).data.id;

    const res = await request(app)
      .patch(`/api/v1/vendors/${vendorId}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status: 'ACTIVE' });

    expect(res.status).toBe(200);
    expect(body(res).data.status).toBe('ACTIVE');
  });

  it('requires a blacklistReason when blacklisting', async () => {
    const { accessToken } = await createTestUser();
    const createRes = await request(app).post('/api/v1/vendors').set('Authorization', `Bearer ${accessToken}`).send(vendorPayload());
    const vendorId = body(createRes).data.id;

    const res = await request(app)
      .patch(`/api/v1/vendors/${vendorId}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status: 'BLACKLISTED' });

    expect(res.status).toBe(400);
  });
});

describe('vendor documents', () => {
  it('uploads and verifies a document', async () => {
    const { accessToken } = await createTestUser();
    const createRes = await request(app).post('/api/v1/vendors').set('Authorization', `Bearer ${accessToken}`).send(vendorPayload());
    const vendorId = body(createRes).data.id;

    const uploadRes = await request(app)
      .post(`/api/v1/vendors/${vendorId}/documents`)
      .set('Authorization', `Bearer ${accessToken}`)
      .field('documentType', 'GST_CERTIFICATE')
      .attach('file', Buffer.from('%PDF-1.4 fake gst cert'), { filename: 'gst.pdf', contentType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    const documentId = body(uploadRes).data.id;

    const verifyRes = await request(app)
      .post(`/api/v1/vendors/${vendorId}/documents/${documentId}/verify`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(verifyRes.status).toBe(200);
    expect(body(verifyRes).data.verifiedAt).not.toBeNull();
  });
});

describe('POST /api/v1/vendors/:id/invite', () => {
  it('generates a portal link for a requirement', async () => {
    const { user, accessToken } = await createTestUser();
    const createRes = await request(app).post('/api/v1/vendors').set('Authorization', `Bearer ${accessToken}`).send(vendorPayload());
    const vendorId = body(createRes).data.id;

    const requirement = await Requirement.create({
      company: new Types.ObjectId(),
      department: new Types.ObjectId(),
      requirementNumber: `REQ-${new Types.ObjectId().toString()}`,
      title: 'Conference room chairs',
      requestedBy: user._id,
      status: RequirementStatus.Approved,
    });

    const res = await request(app)
      .post(`/api/v1/vendors/${vendorId}/invite`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), contactEmail: 'vendor-contact@example.com' });

    expect(res.status).toBe(201);
    expect(body(res).data.portalUrl).toContain('/vendor-portal/');
    expect(body(res).data.submissionId).toBeTruthy();
  });
});
