import { env } from '@config/env';
import { CounterKey, RecordStatus } from '@shared/database';
import { Role as RoleCode } from '@shared/constants';
import { SettingDataType } from '@modules/settings';
import type { IAddress } from '@shared/database';

/**
 * All static seed data lives here, in one place, so the actual seeders
 * (backend/src/database/seed/seeders/*.ts) stay pure orchestration —
 * "what to create," not "what the values are."
 */

// ---------------------------------------------------------------------------
// Company
// ---------------------------------------------------------------------------

/**
 * Placeholder GSTIN/PAN — syntactically valid (they pass the same regex
 * `Company`/`Vendor` validate against) but not a real registration. Meant
 * to be overridden via COMPANY_GSTIN/COMPANY_PAN before a real deployment.
 */
const PLACEHOLDER_GSTIN = '27AAAAA0000A1Z5';
const PLACEHOLDER_PAN = 'AAAAA0000A';

const DEFAULT_COMPANY_ADDRESS: IAddress = {
  line1: 'Registered Office Address Line 1',
  city: 'Mumbai',
  state: 'Maharashtra',
  country: 'India',
  pincode: '400001',
};

export const COMPANY_SEED = {
  name: env.COMPANY_NAME ?? 'Demo Enterprises Pvt Ltd',
  legalName: env.COMPANY_LEGAL_NAME ?? env.COMPANY_NAME ?? 'Demo Enterprises Private Limited',
  gstin: env.COMPANY_GSTIN ?? PLACEHOLDER_GSTIN,
  pan: env.COMPANY_PAN ?? PLACEHOLDER_PAN,
  email: env.COMPANY_EMAIL ?? 'info@example.com',
  phone: env.COMPANY_PHONE ?? null,
  website: null as string | null,
  address: DEFAULT_COMPANY_ADDRESS,
  currency: 'INR',
  financialYearStartMonth: 4,
  timezone: 'Asia/Kolkata',
  status: RecordStatus.Active,
};

// ---------------------------------------------------------------------------
// Branch
// ---------------------------------------------------------------------------

export const BRANCH_SEED = {
  name: 'Head Office',
  code: 'HO',
  address: DEFAULT_COMPANY_ADDRESS,
  contactPerson: null as string | null,
  contactPhone: null as string | null,
  contactEmail: null as string | null,
  isHeadOffice: true,
  status: RecordStatus.Active,
};

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------

export interface DepartmentSeedDefinition {
  name: string;
  code: string;
  description: string;
}

export const DEPARTMENTS_SEED: DepartmentSeedDefinition[] = [
  {
    name: 'Administration',
    code: 'ADMIN',
    description: 'General administration and office management',
  },
  { name: 'Purchase', code: 'PURCHASE', description: 'Procurement and vendor sourcing' },
  {
    name: 'Accounts',
    code: 'ACCOUNTS',
    description: 'Invoice verification and financial accounting',
  },
  { name: 'Payment', code: 'PAYMENT', description: 'Vendor payment processing and release' },
  { name: 'HR', code: 'HR', description: 'Human resources and personnel management' },
  { name: 'IT', code: 'IT', description: 'IT infrastructure, software and hardware' },
  { name: 'Maintenance', code: 'MAINTENANCE', description: 'Facility and equipment maintenance' },
  {
    name: 'Production',
    code: 'PRODUCTION',
    description: 'Manufacturing and production operations',
  },
  { name: 'Quality', code: 'QUALITY', description: 'Quality assurance and control' },
  { name: 'Store', code: 'STORE', description: 'Inventory and warehouse management' },
  { name: 'Finance', code: 'FINANCE', description: 'Financial planning and budgeting' },
];

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

export interface RoleSeedDefinition {
  name: string;
  code: RoleCode;
  description: string;
}

export const ROLES_SEED: RoleSeedDefinition[] = [
  {
    name: 'Super Admin',
    code: RoleCode.SuperAdmin,
    description: 'Full system access, including RBAC and approval matrix configuration',
  },
  {
    name: 'CEO',
    code: RoleCode.Ceo,
    description: 'Final approver for quotations exceeding the director limit; reporting oversight',
  },
  {
    name: 'HOD',
    code: RoleCode.Hod,
    description: 'Head of Department — approves requirements raised within their department',
  },
  {
    name: 'Department User',
    code: RoleCode.DepartmentUser,
    description: 'Raises requirements and manages quotations for their department',
  },
  {
    name: 'Director 1',
    code: RoleCode.Director1,
    description: 'First-tier quotation approver, per the department approval matrix',
  },
  {
    name: 'Director 2',
    code: RoleCode.Director2,
    description: 'Second-tier quotation approver, per the department approval matrix',
  },
  {
    name: 'Accounts',
    code: RoleCode.AccountsDepartment,
    description: 'Verifies vendors and invoices',
  },
  {
    name: 'Payment',
    code: RoleCode.PaymentDepartment,
    description: 'Processes and releases vendor payments',
  },
];

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

export interface PermissionSeedDefinition {
  module: string;
  action: string;
  description: string;
}

/**
 * Beyond the brief's own examples, a handful of `read` actions and an
 * `invoices` module are added — without them the role→permission mapping
 * below (e.g. Accounts' "Invoice Verification") would have nothing to
 * reference. See SEEDING.md for the full rationale.
 */
export const PERMISSIONS_SEED: PermissionSeedDefinition[] = [
  { module: 'company', action: 'create', description: 'Create the company profile' },
  { module: 'company', action: 'read', description: 'View the company profile' },
  { module: 'company', action: 'update', description: 'Update the company profile' },
  { module: 'company', action: 'delete', description: 'Delete the company profile' },

  { module: 'departments', action: 'create', description: 'Create a department' },
  { module: 'departments', action: 'read', description: 'View departments' },
  { module: 'departments', action: 'update', description: 'Update a department' },
  { module: 'departments', action: 'delete', description: 'Delete a department' },

  { module: 'users', action: 'create', description: 'Create a user account' },
  { module: 'users', action: 'read', description: 'View user accounts' },
  { module: 'users', action: 'update', description: 'Update a user account' },
  { module: 'users', action: 'delete', description: 'Delete a user account' },

  { module: 'requirements', action: 'create', description: 'Create a requirement' },
  { module: 'requirements', action: 'read', description: 'View requirements' },
  { module: 'requirements', action: 'edit', description: 'Edit a requirement' },
  {
    module: 'requirements',
    action: 'submit',
    description: 'Submit a requirement for HOD approval',
  },
  { module: 'requirements', action: 'approve', description: 'Approve a requirement' },
  { module: 'requirements', action: 'reject', description: 'Reject a requirement' },

  { module: 'quotations', action: 'read', description: 'View quotations' },
  { module: 'quotations', action: 'upload', description: 'Record a vendor quotation' },
  { module: 'quotations', action: 'submit', description: 'Submit all draft quotations for a requirement to the Director' },
  { module: 'quotations', action: 'compare', description: 'Compare vendor quotations' },
  { module: 'quotations', action: 'select', description: 'Select the winning quotation for a requirement' },
  { module: 'quotations', action: 'finalize', description: 'Finalize the selected quotation' },
  { module: 'quotations', action: 'approve', description: 'Approve a quotation' },
  { module: 'quotations', action: 'reject', description: 'Reject a quotation' },

  { module: 'purchase-orders', action: 'read', description: 'View purchase orders' },
  {
    module: 'purchase-orders',
    action: 'generate',
    description: 'Generate a purchase order from a finalized quotation, and edit it while still a draft',
  },
  { module: 'purchase-orders', action: 'submit', description: 'Submit (lock) a draft purchase order' },
  { module: 'purchase-orders', action: 'send', description: 'Send a purchase order to the vendor by email/WhatsApp' },
  { module: 'purchase-orders', action: 'approve', description: 'Approve a purchase order' },
  { module: 'purchase-orders', action: 'cancel', description: 'Cancel a purchase order' },

  { module: 'grn', action: 'read', description: 'View goods receipt notes' },
  { module: 'grn', action: 'create', description: 'Record a goods receipt note against a sent purchase order' },
  { module: 'grn', action: 'verify', description: 'Verify or reject a recorded goods receipt note' },

  { module: 'vendors', action: 'create', description: 'Create a vendor record' },
  { module: 'vendors', action: 'read', description: 'View vendor records' },
  { module: 'vendors', action: 'approve', description: 'Approve/verify a vendor' },
  { module: 'vendors', action: 'blacklist', description: 'Blacklist a vendor' },
  { module: 'vendors', action: 'invite', description: 'Generate a secure vendor submission link' },

  { module: 'invoices', action: 'create', description: 'Create a draft invoice against a verified GRN' },
  { module: 'invoices', action: 'read', description: 'View invoices' },
  { module: 'invoices', action: 'submit', description: 'Submit a draft invoice for Accounts verification' },
  { module: 'invoices', action: 'verify', description: 'Verify or reject a submitted invoice against its PO/GRN' },

  { module: 'payments', action: 'create', description: 'Record a payment' },
  { module: 'payments', action: 'read', description: 'View payments' },
  { module: 'payments', action: 'approve', description: 'Approve a payment' },
  { module: 'payments', action: 'release', description: 'Release a payment' },

  { module: 'dashboard', action: 'view', description: 'View the dashboard' },
  { module: 'dashboard', action: 'director', description: 'View the Director Dashboard (pending requirements/quotations queue)' },

  { module: 'reports', action: 'view', description: 'View reports' },
  { module: 'reports', action: 'export', description: 'Export reports' },

  { module: 'notifications', action: 'read', description: 'View notifications' },
  { module: 'notifications', action: 'send', description: 'Send a notification' },

  { module: 'settings', action: 'manage', description: 'Manage system settings' },
];

export function permissionCode(def: Pick<PermissionSeedDefinition, 'module' | 'action'>): string {
  return `${def.module}:${def.action}`;
}

// ---------------------------------------------------------------------------
// Role → Permission mapping
// ---------------------------------------------------------------------------

/** Sentinel meaning "every permission in PERMISSIONS_SEED," so Super Admin's set never drifts out of sync as permissions are added. */
export const ALL_PERMISSIONS = Symbol('ALL_PERMISSIONS');

export const ROLE_PERMISSION_MAP: Record<RoleCode, string[] | typeof ALL_PERMISSIONS> = {
  [RoleCode.SuperAdmin]: ALL_PERMISSIONS,

  [RoleCode.Ceo]: [
    'dashboard:view',
    'reports:view',
    'reports:export',
    'departments:read',
    'departments:create',
    'departments:update',
    'users:read',
    'users:create',
    'users:update',
    'requirements:read',
    'quotations:read',
    'quotations:approve',
    'quotations:reject',
    'purchase-orders:read',
    'grn:read',
    'invoices:read',
    'vendors:read',
    'payments:read',
    'notifications:read',
  ],

  // Departments/Users are otherwise read-only outside Super Admin/CEO (see
  // `departments.routes.ts`/`users.routes.ts`) — HOD only ever *views*
  // both now, same as every other non-admin role below.
  [RoleCode.Hod]: [
    'departments:read',
    'users:read',
    'requirements:create',
    'requirements:read',
    'requirements:edit',
    'requirements:submit',
    'requirements:approve',
    'requirements:reject',
    'purchase-orders:read',
    'grn:read',
    'notifications:read',
  ],

  [RoleCode.Director1]: [
    'departments:read',
    'users:read',
    'requirements:read',
    'quotations:read',
    'quotations:compare',
    'quotations:select',
    'quotations:finalize',
    'quotations:approve',
    'quotations:reject',
    'purchase-orders:read',
    'grn:read',
    'dashboard:director',
    'notifications:read',
    // "After Director Finalizes a quotation, generate a secure Vendor
    // Invitation" — Vendor Portal Phase 1's `POST /vendors/invite`.
    'vendors:read',
    'vendors:invite',
  ],
  [RoleCode.Director2]: [
    'departments:read',
    'users:read',
    'requirements:read',
    'quotations:read',
    'quotations:compare',
    'quotations:select',
    'quotations:finalize',
    'quotations:approve',
    'quotations:reject',
    'purchase-orders:read',
    'grn:read',
    'dashboard:director',
    'notifications:read',
    'vendors:read',
    'vendors:invite',
  ],

  [RoleCode.AccountsDepartment]: [
    'departments:read',
    'users:read',
    'vendors:create',
    'vendors:read',
    'vendors:approve',
    'vendors:blacklist',
    'vendors:invite',
    'quotations:read',
    'purchase-orders:read',
    'grn:read',
    'grn:verify',
    'invoices:read',
    'invoices:verify',
    'payments:read',
    'notifications:read',
  ],

  [RoleCode.PaymentDepartment]: [
    'departments:read',
    'users:read',
    'purchase-orders:read',
    'grn:read',
    'invoices:read',
    'payments:create',
    'payments:read',
    'payments:approve',
    'payments:release',
    'notifications:read',
  ],

  [RoleCode.DepartmentUser]: [
    'departments:read',
    'users:read',
    'requirements:create',
    'requirements:read',
    'requirements:edit',
    'requirements:submit',
    'quotations:read',
    'quotations:upload',
    'quotations:submit',
    'quotations:compare',
    'purchase-orders:read',
    'purchase-orders:generate',
    'purchase-orders:submit',
    'purchase-orders:send',
    'purchase-orders:cancel',
    'grn:read',
    'grn:create',
    'invoices:read',
    'invoices:create',
    'invoices:submit',
    'vendors:read',
    'vendors:invite',
    // Manual Entry's "new vendor" option (a quotation from a vendor not
    // yet on file) reuses the vendors module's own `POST /vendors` —
    // Department User needs this to actually onboard one inline instead
    // of being blocked until someone with `vendors:create` does it first.
    'vendors:create',
    'notifications:read',
  ],
};

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export interface SettingSeedDefinition {
  key: string;
  value: unknown;
  dataType: SettingDataType;
  category: string;
  description: string;
  isEditable: boolean;
}

export const SETTINGS_SEED: SettingSeedDefinition[] = [
  {
    key: 'general.currency',
    value: 'INR',
    dataType: SettingDataType.String,
    category: 'general',
    description: 'Default currency for the system',
    isEditable: true,
  },
  {
    key: 'general.financialYearStartMonth',
    value: 4,
    dataType: SettingDataType.Number,
    category: 'general',
    description: 'Month (1-12) the financial year starts in',
    isEditable: true,
  },
  {
    key: 'general.timezone',
    value: 'Asia/Kolkata',
    dataType: SettingDataType.String,
    category: 'general',
    description: 'Default timezone for displayed dates/times',
    isEditable: true,
  },
  {
    key: 'security.passwordPolicy',
    value: { minLength: 8, requireUppercase: true, requireNumber: true, requireSpecialChar: true },
    dataType: SettingDataType.Object,
    category: 'security',
    description: 'Minimum password requirements enforced at account creation/change',
    isEditable: true,
  },
  {
    key: 'security.sessionTimeoutMinutes',
    value: 30,
    dataType: SettingDataType.Number,
    category: 'security',
    description: 'Idle session timeout, in minutes',
    isEditable: true,
  },
  {
    key: 'security.maxLoginAttempts',
    value: 5,
    dataType: SettingDataType.Number,
    category: 'security',
    description: 'Failed login attempts allowed before an account is locked',
    isEditable: true,
  },
  {
    key: 'uploads.maxFileSizeMB',
    value: env.MAX_FILE_SIZE_MB,
    dataType: SettingDataType.Number,
    category: 'uploads',
    description: 'Maximum upload size, in megabytes',
    isEditable: true,
  },
  {
    key: 'uploads.allowedFileTypes',
    value: ['pdf', 'png', 'jpg', 'jpeg', 'webp'],
    dataType: SettingDataType.Array,
    category: 'uploads',
    description: 'File extensions accepted by upload endpoints',
    isEditable: true,
  },
  {
    key: 'notifications.email.enabled',
    value: true,
    dataType: SettingDataType.Boolean,
    category: 'notifications',
    description: 'Whether outbound email notifications are enabled',
    isEditable: true,
  },
  {
    key: 'notifications.whatsapp.enabled',
    value: false,
    dataType: SettingDataType.Boolean,
    category: 'notifications',
    description:
      'Whether outbound WhatsApp notifications are enabled (integration not yet implemented)',
    isEditable: true,
  },
  {
    key: 'numbering.requirement.prefix',
    value: CounterKey.Requirement,
    dataType: SettingDataType.String,
    category: 'numbering',
    description: 'Prefix used when formatting requirement numbers',
    isEditable: false,
  },
  {
    key: 'numbering.quotation.prefix',
    value: CounterKey.Quotation,
    dataType: SettingDataType.String,
    category: 'numbering',
    description: 'Prefix used when formatting quotation numbers',
    isEditable: false,
  },
  {
    key: 'numbering.purchaseOrder.prefix',
    value: CounterKey.PurchaseOrder,
    dataType: SettingDataType.String,
    category: 'numbering',
    description: 'Prefix used when formatting purchase order numbers',
    isEditable: false,
  },
  {
    key: 'numbering.grn.prefix',
    value: CounterKey.Grn,
    dataType: SettingDataType.String,
    category: 'numbering',
    description: 'Prefix used when formatting GRN numbers',
    isEditable: false,
  },
  {
    key: 'numbering.invoice.prefix',
    value: CounterKey.Invoice,
    dataType: SettingDataType.String,
    category: 'numbering',
    description: 'Prefix used when formatting invoice numbers',
    isEditable: false,
  },
  {
    key: 'numbering.payment.prefix',
    value: CounterKey.Payment,
    dataType: SettingDataType.String,
    category: 'numbering',
    description: 'Prefix used when formatting payment numbers',
    isEditable: false,
  },
  {
    key: 'numbering.vendor.prefix',
    value: CounterKey.Vendor,
    dataType: SettingDataType.String,
    category: 'numbering',
    description: 'Prefix used when formatting vendor codes',
    isEditable: false,
  },
];

// ---------------------------------------------------------------------------
// Approval Matrix
// ---------------------------------------------------------------------------

/**
 * A single starter tier covering every amount, with no directors/CEO
 * assigned yet — Super Admin assigns real people and can add further
 * tiers once director/CEO accounts exist. See DATABASE_ARCHITECTURE.md §6.
 */
export const APPROVAL_MATRIX_SEED = {
  minAmount: 0,
  maxAmount: null as number | null,
  priority: 100,
  currency: 'INR',
  status: RecordStatus.Active,
};

// ---------------------------------------------------------------------------
// Counters
// ---------------------------------------------------------------------------

export const COUNTERS_SEED: { key: CounterKey; yearWise: boolean }[] = [
  { key: CounterKey.Requirement, yearWise: true },
  { key: CounterKey.Quotation, yearWise: true },
  { key: CounterKey.PurchaseOrder, yearWise: true },
  { key: CounterKey.Grn, yearWise: true },
  { key: CounterKey.Invoice, yearWise: true },
  { key: CounterKey.Payment, yearWise: true },
  { key: CounterKey.Vendor, yearWise: false },
  { key: CounterKey.Company, yearWise: false },
  { key: CounterKey.User, yearWise: false },
  { key: CounterKey.Department, yearWise: false },
];

// ---------------------------------------------------------------------------
// Super Admin
// ---------------------------------------------------------------------------

export const SUPER_ADMIN_SEED = {
  firstName: env.SUPER_ADMIN_FIRST_NAME ?? 'Super',
  lastName: env.SUPER_ADMIN_LAST_NAME ?? 'Admin',
  phone: env.SUPER_ADMIN_PHONE ?? null,
  isEmailVerified: true,
  status: RecordStatus.Active,
};
