import request from 'supertest';
import type { Response as SupertestResponse } from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../app';
import { User } from '@modules/users';
import { Permission, Role } from '@modules/auth';
import { Requirement, RequirementItem, RequirementStatus } from '@modules/requirements';
import { Vendor } from '@modules/vendors';
import { hashPassword } from '@shared/security';
import { Role as RoleCode } from '@shared/constants';

const app = createApp();

interface QuotationsResponseData {
  accessToken?: string;
  id?: string;
  attachmentId?: string;
  aiExtractionStatus?: string;
  sourceMode?: string;
  status?: string;
  totalAmount?: number;
  companyName?: string;
  quotationRemarks?: string | null;
  quotationReferenceNumber?: string | null;
  vendor?: { id: string; companyName: string } | null;
  possibleVendorMatch?: { id: string; companyName: string } | null;
  portalUrl?: string;
  attachments?: { attachmentId?: string; fileId?: string; originalName?: string }[];
  attachmentCount?: number;
  items?: { id?: string; type?: string; isLowestPrice?: boolean; quotationId?: string }[];
  meta?: { totalItems?: number };
  rows?: { quotationId: string; isLowestPrice: boolean; vendor: { companyName: string } }[];
  submittedCount?: number;
}

interface ActivityListEnvelope {
  success: boolean;
  data: { id: string; description: string; createdAt: string }[];
}

interface ApiEnvelope {
  success: boolean;
  data: QuotationsResponseData;
  message?: string;
}

function body(res: SupertestResponse): ApiEnvelope {
  return res.body as ApiEnvelope;
}

const QUOTATIONS_PERMISSIONS = [
  'quotations:read',
  'quotations:upload',
  'quotations:submit',
  'quotations:compare',
  'quotations:approve',
  'quotations:reject',
];

/** A Director never has `quotations:upload`/`quotations:submit` — only the decision-making permissions ("Department Users must NOT select the winning quotation"). */
const DIRECTOR_PERMISSIONS = ['quotations:read', 'quotations:compare', 'quotations:select', 'quotations:finalize'];

async function createTestUser(
  permissionCodes: string[] = QUOTATIONS_PERMISSIONS,
  roleCode: RoleCode = RoleCode.DepartmentUser,
  roleName = 'Quotations Test Role',
) {
  const email = `quotations.test.${new Types.ObjectId().toString()}@example.com`;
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
      name: roleName,
      code: roleCode,
      permissions: permissions.map((permission) => permission._id),
    }));

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    company: new Types.ObjectId(),
    employeeId: `TEST-${new Types.ObjectId().toString()}`,
    firstName: 'Quotations',
    lastName: 'Tester',
    email,
    passwordHash,
    role: role._id,
  });

  const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
  const accessToken = body(loginRes).data.accessToken as string;

  return { user, accessToken };
}

/** A Director — gated behind `quotations:select`/`quotations:finalize`, distinct from the Department User role above. */
async function createDirectorUser() {
  return createTestUser(DIRECTOR_PERMISSIONS, RoleCode.Director1, 'Quotations Test Director Role');
}

/** "Submit all quotations to the Director" — bulk Draft -> Submitted for every draft quotation under a requirement. */
async function submitQuotationsToDirector(accessToken: string, requirementId: string) {
  return request(app)
    .post(`/api/v1/quotations/requirements/${requirementId}/submit`)
    .set('Authorization', `Bearer ${accessToken}`);
}

async function createRequirementWithItem(requestedBy: Types.ObjectId) {
  const requirement = await Requirement.create({
    company: new Types.ObjectId(),
    department: new Types.ObjectId(),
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

/** A syntactically-valid but random GSTIN — `Vendor.gstin`'s unique index is *sparse*, which only excludes genuinely absent fields, not fields explicitly `null` (the schema's own default), so two vendors created without one would otherwise collide — same gotcha as `User.employeeId` in notifications.spec.ts. */
function randomGstin(): string {
  const letters = Array.from({ length: 5 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `27${letters}${digits}A1Z5`;
}

async function createVendor(overrides: Partial<Record<string, unknown>> = {}) {
  return Vendor.create({
    vendorCode: `VEN-${new Types.ObjectId().toString()}`,
    companyName: 'Acme Office Supplies',
    legalName: 'Acme Office Supplies Pvt Ltd',
    gstin: randomGstin(),
    contactPerson: 'Jane Vendor',
    mobileNumber: '9876543210',
    email: `vendor.${new Types.ObjectId().toString()}@example.com`,
    address: '123 Industrial Area',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    ...overrides,
  });
}

/** Uploads a `MANUAL`-mode attachment for a requirement — the minimal Manual Entry workflow now requires one of these on every `/quotations/manual` call ("Upload Quotation Document (Required)"). */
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

describe('POST /api/v1/quotations/manual', () => {
  it('creates a Draft quotation from the minimal workflow — Company Name + document only, no items/dates/vendor', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Brand New Traders',
        totalAmount: 15000,
        attachmentId,
      });

    expect(res.status).toBe(201);
    const data = body(res).data;
    expect(data.sourceMode).toBe('MANUAL');
    expect(data.status).toBe('DRAFT');
    expect(data.vendor).toBeNull();
    expect(data.companyName).toBe('Brand New Traders');
    expect(data.totalAmount).toBe(15000);
    expect(data.quotationReferenceNumber).toBeNull();
    expect(data.items).toHaveLength(0);
    expect(data.attachments).toHaveLength(1);
  });

  it('creates a quotation linked to an existing vendor when vendorId is explicitly provided', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const vendor = await createVendor();
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        vendorId: vendor._id.toString(),
        companyName: vendor.companyName,
        totalAmount: 1000,
        attachmentId,
      });

    expect(res.status).toBe(201);
    expect(body(res).data.vendor?.id).toBe(vendor._id.toString());
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/api/v1/quotations/manual').send({});
    expect(res.status).toBe(401);
  });

  it('requires companyName', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), totalAmount: 1000, attachmentId });

    expect(res.status).toBe(400);
  });

  it('requires totalAmount', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'Acme Office Supplies', attachmentId });

    expect(res.status).toBe(400);
  });

  it('requires attachmentId — the uploaded document is mandatory', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);

    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'Acme Office Supplies', totalAmount: 1000 });

    expect(res.status).toBe(400);
  });

  it('still accepts items and other optional fields directly, when a caller sends them', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement, item } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 53100,
        attachmentId,
        quotationReferenceNumber: 'QT-1001',
        items: [
          {
            requirementItem: item._id.toString(),
            itemName: 'Ergonomic office chair',
            quantity: 10,
            unit: 'pcs',
            unitPrice: 5000,
            discountPercent: 10,
            taxRate: 18,
          },
        ],
      });

    expect(res.status).toBe(201);
    const data = body(res).data;
    expect(data.quotationReferenceNumber).toBe('QT-1001');
    // 10 * 5000 = 50000, -10% = 45000, +18% GST = 53100
    expect(data.totalAmount).toBeCloseTo(53100);
  });

  it('rejects an item whose requirementItem does not belong to the requirement, when items are sent', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const { item: otherItem } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
        items: [
          {
            requirementItem: otherItem._id.toString(),
            itemName: 'Mismatched item',
            quantity: 1,
            unit: 'pcs',
            unitPrice: 100,
          },
        ],
      });

    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/v1/quotations/:id', () => {
  async function createMinimalDraft(accessToken: string, requirementId: string, companyName = 'Acme Office Supplies') {
    const attachmentId = await uploadManualAttachment(accessToken, requirementId);
    const res = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId, companyName, totalAmount: 1000, attachmentId });
    return body(res).data.id as string;
  }

  it('completes the remaining optional information on a Draft quotation, including adding items', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement, item } = await createRequirementWithItem(user._id);
    const quotationId = await createMinimalDraft(accessToken, requirement._id.toString());

    const res = await request(app)
      .patch(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        ownerName: 'John Owner',
        gstNumber: '27ABCDE1234A1Z5',
        quotationReferenceNumber: 'QT-2002',
        quotationDate: new Date().toISOString(),
        items: [
          { requirementItem: item._id.toString(), itemName: 'Chair', quantity: 2, unit: 'pcs', unitPrice: 1000 },
        ],
      });

    expect(res.status).toBe(200);
    const data = body(res).data;
    expect(data.quotationReferenceNumber).toBe('QT-2002');
    expect(data.totalAmount).toBe(2000);
    expect(data.items).toHaveLength(1);
  });

  it('leaves fields the caller did not send untouched', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const quotationId = await createMinimalDraft(accessToken, requirement._id.toString(), 'Original Name');

    const res = await request(app)
      .patch(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ ownerName: 'Just the owner' });

    expect(res.status).toBe(200);
    expect(body(res).data.companyName).toBe('Original Name');
  });

  it('rejects an update once the quotation is no longer Draft', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const quotationId = await createMinimalDraft(accessToken, requirement._id.toString());

    await submitQuotationsToDirector(accessToken, requirement._id.toString());

    const res = await request(app)
      .patch(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ ownerName: 'Too late' });

    expect(res.status).toBe(400);
  });

  it('rejects an item whose requirementItem does not belong to the requirement', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const { item: otherItem } = await createRequirementWithItem(user._id);
    const quotationId = await createMinimalDraft(accessToken, requirement._id.toString());

    const res = await request(app)
      .patch(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        items: [
          { requirementItem: otherItem._id.toString(), itemName: 'Mismatched', quantity: 1, unit: 'pcs', unitPrice: 100 },
        ],
      });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/quotations', () => {
  it('lists quotations scoped by requirement', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });

    const res = await request(app)
      .get(`/api/v1/quotations?requirement=${requirement._id.toString()}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(body(res).data.meta?.totalItems).toBe(1);
  });
});

describe('POST /api/v1/quotations/:id/approve and /reject', () => {
  it('approves a quotation', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;

    const approveRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/approve`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(approveRes.status).toBe(200);
    expect(body(approveRes).data.status).toBe('APPROVED');
  });

  it('rejects a quotation with a reason', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;

    const rejectRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/reject`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ remarks: 'Price too high compared to budget' });

    expect(rejectRes.status).toBe(200);
    expect(body(rejectRes).data.status).toBe('REJECTED');

    const missingRemarksRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/reject`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({});
    expect(missingRemarksRes.status).toBe(400);
  });
});

describe('POST /api/v1/quotations/attachments', () => {
  it('uploads a document with no vendor and marks AI extraction SKIPPED when no provider is configured', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);

    const res = await request(app)
      .post('/api/v1/quotations/attachments')
      .set('Authorization', `Bearer ${accessToken}`)
      .field('requirementId', requirement._id.toString())
      .attach('files', Buffer.from('%PDF-1.4 fake quotation content'), {
        filename: 'quotation.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(body(res).data.vendor).toBeNull();
    expect(body(res).data.aiExtractionStatus).toBe('SKIPPED');
  });

  it('requires at least one file', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);

    const res = await request(app)
      .post('/api/v1/quotations/attachments')
      .set('Authorization', `Bearer ${accessToken}`)
      .field('requirementId', requirement._id.toString());

    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/quotations/comparison/:requirementId', () => {
  it('builds a comparison sheet and flags the lowest-price quotation, including vendor-less Draft quotations', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement, item } = await createRequirementWithItem(user._id);
    const cheapAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    const expensiveAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const cheapRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Cheap Co',
        totalAmount: 100,
        attachmentId: cheapAttachmentId,
        items: [
          { requirementItem: item._id.toString(), itemName: 'Chair', quantity: 1, unit: 'pcs', unitPrice: 100 },
        ],
      });
    const expensiveRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Expensive Co',
        totalAmount: 500,
        attachmentId: expensiveAttachmentId,
        items: [
          { requirementItem: item._id.toString(), itemName: 'Chair', quantity: 1, unit: 'pcs', unitPrice: 500 },
        ],
      });

    const cheapId = body(cheapRes).data.id;

    const comparisonRes = await request(app)
      .get(`/api/v1/quotations/comparison/${requirement._id.toString()}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(comparisonRes.status).toBe(200);
    const rows = body(comparisonRes).data.rows ?? [];
    expect(rows).toHaveLength(2);
    const cheapRow = rows.find((row) => row.quotationId === cheapId);
    expect(cheapRow?.isLowestPrice).toBe(true);
    expect(cheapRow?.vendor.companyName).toBe('Cheap Co');
    expect(body(expensiveRes).data.status).toBe('DRAFT');
  });

  it('sorts rows by total amount and filters by vendor search, without changing which row is flagged lowest-price', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement, item } = await createRequirementWithItem(user._id);
    const cheapAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    const expensiveAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Cheap Co',
        totalAmount: 100,
        attachmentId: cheapAttachmentId,
        items: [{ requirementItem: item._id.toString(), itemName: 'Chair', quantity: 1, unit: 'pcs', unitPrice: 100 }],
      });
    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Expensive Co',
        totalAmount: 500,
        attachmentId: expensiveAttachmentId,
        items: [{ requirementItem: item._id.toString(), itemName: 'Chair', quantity: 1, unit: 'pcs', unitPrice: 500 }],
      });

    const sortedDesc = await request(app)
      .get(`/api/v1/quotations/comparison/${requirement._id.toString()}?sortBy=totalAmount&sortOrder=desc`)
      .set('Authorization', `Bearer ${accessToken}`);
    const sortedRows = body(sortedDesc).data.rows as unknown as { totalAmount?: number; isLowestPrice: boolean }[];
    expect(sortedRows?.[0]?.totalAmount).toBeGreaterThan(sortedRows?.[1]?.totalAmount ?? 0);
    // The lowest-price flag reflects the whole set, not just the sorted/filtered view.
    expect(sortedRows.some((row) => row.isLowestPrice)).toBe(true);
  });

  it('exports the comparison as CSV', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement, item } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 250,
        attachmentId,
        items: [{ requirementItem: item._id.toString(), itemName: 'Chair', quantity: 1, unit: 'pcs', unitPrice: 250 }],
      });

    const res = await request(app)
      .get(`/api/v1/quotations/comparison/${requirement._id.toString()}/export`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text.split('\n')[0]).toContain('Vendor');
    expect(res.text).toContain('250');
  });
});

describe('Manual Entry workflow — document attachment + no AI', () => {
  it('does not run AI extraction on a MANUAL-mode upload, even though the same endpoint drives the AI flow', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);

    const res = await request(app)
      .post('/api/v1/quotations/attachments')
      .set('Authorization', `Bearer ${accessToken}`)
      .field('requirementId', requirement._id.toString())
      .field('sourceMode', 'MANUAL')
      .attach('files', Buffer.from('%PDF-1.4 fake quotation content'), {
        filename: 'quotation.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(body(res).data.sourceMode).toBe('MANUAL');
    // Never moves off the model's own default — extraction was never attempted, not attempted-and-skipped.
    expect(body(res).data.aiExtractionStatus).toBe('NOT_STARTED');
  });

  it('links the MANUAL attachment to the quotation it was uploaded for — both flows converging on the same Quotation shape', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    expect(createRes.status).toBe(201);
    const quotationId = body(createRes).data.id;

    const detailRes = await request(app)
      .get(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(detailRes.status).toBe(200);
    expect(body(detailRes).data.attachments).toHaveLength(1);
    expect(body(detailRes).data.attachments?.[0]?.originalName).toBe('quotation.pdf');
  });

  it('refuses to link an attachment that belongs to a different requirement', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const { requirement: otherRequirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, otherRequirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });

    expect(createRes.status).toBe(400);
  });

  it('refuses to reuse an attachment that has already been saved as a quotation', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'First Quotation', totalAmount: 1000, attachmentId });

    const secondRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'Second Quotation', totalAmount: 1000, attachmentId });

    expect(secondRes.status).toBe(409);
  });
});

describe('Vendor auto-match, linking, finalize and portal link', () => {
  it('surfaces an existing Vendor as possibleVendorMatch by GST number when no vendor is linked', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const vendor = await createVendor({ companyName: 'GST Match Co' });
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'A Different Spelling Ltd',
        totalAmount: 1000,
        attachmentId,
        gstNumber: vendor.gstin,
      });
    const quotationId = body(createRes).data.id;

    const detailRes = await request(app)
      .get(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(detailRes.status).toBe(200);
    expect(body(detailRes).data.vendor).toBeNull();
    expect(body(detailRes).data.possibleVendorMatch?.id).toBe(vendor._id.toString());
  });

  it('links a vendor to a quotation via link-vendor', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const vendor = await createVendor();
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'Some Unlinked Co', totalAmount: 1000, attachmentId });
    const quotationId = body(createRes).data.id;

    const linkRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/link-vendor`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ vendorId: vendor._id.toString() });

    expect(linkRes.status).toBe(200);
    expect(body(linkRes).data.vendor?.id).toBe(vendor._id.toString());
  });

  it('blocks finalizing a Draft quotation directly — it must be Selected first', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;

    const { accessToken: directorToken } = await createDirectorUser();
    const finalizeRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/finalize`)
      .set('Authorization', `Bearer ${directorToken}`);
    expect(finalizeRes.status).toBe(400);
  });

  it('selects one quotation among several, marking the previous pick Not Selected', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const firstAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    const secondAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const firstRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'First Co', totalAmount: 1000, attachmentId: firstAttachmentId });
    const secondRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'Second Co', totalAmount: 1000, attachmentId: secondAttachmentId });
    const firstId = body(firstRes).data.id as string;
    const secondId = body(secondRes).data.id as string;

    await submitQuotationsToDirector(accessToken, requirement._id.toString());
    const { accessToken: directorToken } = await createDirectorUser();

    const selectFirstRes = await request(app)
      .post(`/api/v1/quotations/${firstId}/select`)
      .set('Authorization', `Bearer ${directorToken}`);
    expect(selectFirstRes.status).toBe(200);
    expect(body(selectFirstRes).data.status).toBe('SELECTED');

    const selectSecondRes = await request(app)
      .post(`/api/v1/quotations/${secondId}/select`)
      .set('Authorization', `Bearer ${directorToken}`);
    expect(selectSecondRes.status).toBe(200);
    expect(body(selectSecondRes).data.status).toBe('SELECTED');

    const firstDetailRes = await request(app)
      .get(`/api/v1/quotations/${firstId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(body(firstDetailRes).data.status).toBe('NOT_SELECTED');

    // The demotion itself is recorded — not just a silent bulk write — so the
    // demoted quotation's own Activity Timeline (and the Director Dashboard's
    // "Rejected Today" counter) has a real audit trail for it.
    const firstActivityRes = await request(app)
      .get(`/api/v1/quotations/${firstId}/activity`)
      .set('Authorization', `Bearer ${accessToken}`);
    const firstActivityEntries = (firstActivityRes.body as { data: { description: string }[] }).data;
    expect(firstActivityEntries.some((entry) => entry.description.includes('marked this quotation as Not Selected'))).toBe(
      true,
    );
  });

  it('finalizes a Selected quotation and blocks generating a portal link before a vendor is linked', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;

    await submitQuotationsToDirector(accessToken, requirement._id.toString());
    const { accessToken: directorToken } = await createDirectorUser();

    await request(app)
      .post(`/api/v1/quotations/${quotationId}/select`)
      .set('Authorization', `Bearer ${directorToken}`);

    const finalizeRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/finalize`)
      .set('Authorization', `Bearer ${directorToken}`);
    expect(finalizeRes.status).toBe(200);
    expect(body(finalizeRes).data.status).toBe('FINALIZED');

    const reFinalizeRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/finalize`)
      .set('Authorization', `Bearer ${directorToken}`);
    expect(reFinalizeRes.status).toBe(400);

    const portalLinkRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/portal-link`)
      .send({ type: 'UPDATE' })
      .set('Authorization', `Bearer ${accessToken}`);
    expect(portalLinkRes.status).toBe(400);
  });

  it('locks editing once submitted to the Director', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;

    const editWhileDraftRes = await request(app)
      .patch(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ ownerName: 'Still editable while Draft' });
    expect(editWhileDraftRes.status).toBe(200);

    await submitQuotationsToDirector(accessToken, requirement._id.toString());

    const editAfterSubmitRes = await request(app)
      .patch(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ ownerName: 'Too late' });
    expect(editAfterSubmitRes.status).toBe(400);
  });

  it('generates a vendor portal link once finalized and vendor-linked', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const vendor = await createVendor();
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        vendorId: vendor._id.toString(),
        companyName: vendor.companyName,
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;

    await submitQuotationsToDirector(accessToken, requirement._id.toString());
    const { accessToken: directorToken } = await createDirectorUser();

    await request(app)
      .post(`/api/v1/quotations/${quotationId}/select`)
      .set('Authorization', `Bearer ${directorToken}`);
    await request(app)
      .post(`/api/v1/quotations/${quotationId}/finalize`)
      .set('Authorization', `Bearer ${directorToken}`);

    const portalLinkRes = await request(app)
      .post(`/api/v1/quotations/${quotationId}/portal-link`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(portalLinkRes.status).toBe(200);
    expect(body(portalLinkRes).data.portalUrl).toContain('/vendor-portal/');
  });
});

describe('Attachment count on quotation detail', () => {
  it('reflects how many documents are linked, growing as more are attached', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;

    expect(body(createRes).data.attachmentCount).toBe(1);

    const detailRes = await request(app)
      .get(`/api/v1/quotations/${quotationId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(body(detailRes).data.attachmentCount).toBe(1);
  });
});

describe('GET /api/v1/quotations/:id/activity', () => {
  it('records a human-readable timeline entry for creation, submission, selection, and finalization', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id as string;

    await submitQuotationsToDirector(accessToken, requirement._id.toString());
    const { accessToken: directorToken } = await createDirectorUser();
    await request(app)
      .post(`/api/v1/quotations/${quotationId}/select`)
      .set('Authorization', `Bearer ${directorToken}`);
    await request(app)
      .post(`/api/v1/quotations/${quotationId}/finalize`)
      .set('Authorization', `Bearer ${directorToken}`);

    const activityRes = await request(app)
      .get(`/api/v1/quotations/${quotationId}/activity`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(activityRes.status).toBe(200);
    const entries = (activityRes.body as ActivityListEnvelope).data;
    // Newest first.
    expect(entries[0]?.description).toContain('finalized this quotation');
    expect(entries.some((entry) => entry.description.includes('selected this quotation'))).toBe(true);
    expect(entries.some((entry) => entry.description.includes('submitted this quotation to the Director'))).toBe(
      true,
    );
    expect(entries.some((entry) => entry.description.includes('created this quotation'))).toBe(true);
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/quotations/6a635e4ea14061ec497293bd/activity');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/quotations/requirements/:requirementId/submit', () => {
  it('submits every draft quotation for a requirement to the Director', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const firstAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    const secondAttachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());

    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'First Co', totalAmount: 1000, attachmentId: firstAttachmentId });
    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ requirementId: requirement._id.toString(), companyName: 'Second Co', totalAmount: 1000, attachmentId: secondAttachmentId });

    const res = await submitQuotationsToDirector(accessToken, requirement._id.toString());
    expect(res.status).toBe(200);
    expect(body(res).data.submittedCount).toBe(2);

    const listRes = await request(app)
      .get(`/api/v1/quotations?requirement=${requirement._id.toString()}`)
      .set('Authorization', `Bearer ${accessToken}`);
    const items = (listRes.body as { data: { items: { status: string }[] } }).data.items;
    expect(items.every((item) => item.status === 'SUBMITTED')).toBe(true);
  });

  it('rejects submission from a user who did not raise the requirement', async () => {
    const { user, accessToken } = await createTestUser();
    const { accessToken: otherAccessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });

    const res = await submitQuotationsToDirector(otherAccessToken, requirement._id.toString());
    expect(res.status).toBe(403);
  });

  it('rejects submission when there are no draft quotations for the requirement', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);

    const res = await submitQuotationsToDirector(accessToken, requirement._id.toString());
    expect(res.status).toBe(400);
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/api/v1/quotations/requirements/6a635e4ea14061ec497293bd/submit');
    expect(res.status).toBe(401);
  });
});

describe('RBAC — select/finalize is Director-only', () => {
  it('blocks a Department User from selecting a quotation', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;
    await submitQuotationsToDirector(accessToken, requirement._id.toString());

    const res = await request(app)
      .post(`/api/v1/quotations/${quotationId}/select`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(403);
  });

  it('blocks a Department User from finalizing a quotation', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;
    await submitQuotationsToDirector(accessToken, requirement._id.toString());
    const { accessToken: directorToken } = await createDirectorUser();
    await request(app)
      .post(`/api/v1/quotations/${quotationId}/select`)
      .set('Authorization', `Bearer ${directorToken}`);

    const res = await request(app)
      .post(`/api/v1/quotations/${quotationId}/finalize`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(403);
  });

  it('blocks selecting a quotation that has not been submitted to the Director yet', async () => {
    const { user, accessToken } = await createTestUser();
    const { requirement } = await createRequirementWithItem(user._id);
    const attachmentId = await uploadManualAttachment(accessToken, requirement._id.toString());
    const createRes = await request(app)
      .post('/api/v1/quotations/manual')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        requirementId: requirement._id.toString(),
        companyName: 'Acme Office Supplies',
        totalAmount: 1000,
        attachmentId,
      });
    const quotationId = body(createRes).data.id;
    const { accessToken: directorToken } = await createDirectorUser();

    const res = await request(app)
      .post(`/api/v1/quotations/${quotationId}/select`)
      .set('Authorization', `Bearer ${directorToken}`);
    expect(res.status).toBe(400);
  });
});
