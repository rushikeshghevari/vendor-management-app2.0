import type { Model, PipelineStage, Types } from 'mongoose';
import { env } from '@config/env';
import { logger } from '@shared/logger';
import { Company, Branch, Department } from '@modules/departments';
import { Role, Permission } from '@modules/auth';
import { Setting } from '@modules/settings';
import { ApprovalMatrix } from '@modules/director';
import { User } from '@modules/users';
import { Counter } from '@shared/database';
import {
  seedApprovalMatrix,
  seedBranch,
  seedCompany,
  seedCounters,
  seedDepartments,
  seedPermissions,
  seedRoles,
  seedSettings,
  seedSuperAdmin,
  syncRolePermissions,
} from './seeders';
import {
  BRANCH_SEED,
  COMPANY_SEED,
  COUNTERS_SEED,
  DEPARTMENTS_SEED,
  PERMISSIONS_SEED,
  ROLES_SEED,
  SETTINGS_SEED,
  permissionCode,
} from './seedConstants';
import { deleteSeeded, SeedSummary } from './seedHelpers';

// ---------------------------------------------------------------------------
// Composable seed groups — each accepts an optional shared `summary` so
// `seedAll()` can thread one report through every group, while the
// individual npm scripts (`seed:masters`, `seed:roles`) can call a group
// standalone with its own fresh summary.
// ---------------------------------------------------------------------------

/** Company, Branch, Departments, Settings, Counters — org structure and configuration, no RBAC dependency. */
export async function seedMasters(
  summary: SeedSummary = new SeedSummary(),
): Promise<{ summary: SeedSummary; companyId: Types.ObjectId; branchId: Types.ObjectId }> {
  const { company, created: companyCreated } = await seedCompany();
  summary.record('Company', companyCreated ? 1 : 0, companyCreated ? 0 : 1);

  const { branch, created: branchCreated } = await seedBranch(company._id);
  summary.record('Branch', branchCreated ? 1 : 0, branchCreated ? 0 : 1);

  const { created: deptCreated, skipped: deptSkipped } = await seedDepartments(
    company._id,
    branch._id,
  );
  summary.record('Departments', deptCreated, deptSkipped);

  const { created: settingsCreated, skipped: settingsSkipped } = await seedSettings();
  summary.record('Settings', settingsCreated, settingsSkipped);

  const { created: counterCreated, skipped: counterSkipped } = await seedCounters();
  summary.record('Counters', counterCreated, counterSkipped);

  return { summary, companyId: company._id, branchId: branch._id };
}

/** Permissions, then Roles mapped to them — always seeds permissions first so this is correct even run standalone. */
export async function seedRolesAndPermissions(
  summary: SeedSummary = new SeedSummary(),
): Promise<SeedSummary> {
  const { permissionsByCode, created: permCreated, skipped: permSkipped } = await seedPermissions();
  summary.record('Permissions', permCreated, permSkipped);

  const { created: roleCreated, skipped: roleSkipped } = await seedRoles(permissionsByCode);
  summary.record('Roles', roleCreated, roleSkipped);

  return summary;
}

/** Permissions only — no role mapping. */
export async function seedPermissionsOnly(
  summary: SeedSummary = new SeedSummary(),
): Promise<SeedSummary> {
  const { created, skipped } = await seedPermissions();
  summary.record('Permissions', created, skipped);
  return summary;
}

/**
 * Non-destructive alternative to `seed:reset` for the specific case of
 * "I added a permission to `ROLE_PERMISSION_MAP` after roles already
 * existed" — grants each already-seeded role whatever permissions it's
 * now missing per the mapping, without touching Company/Branch/
 * Departments (and therefore without invalidating any `User.department`/
 * `Requirement.department` reference the way `seed:reset`'s delete +
 * recreate would).
 */
export async function syncPermissions(summary: SeedSummary = new SeedSummary()): Promise<SeedSummary> {
  const { permissionsByCode, created: permCreated, skipped: permSkipped } = await seedPermissions();
  summary.record('Permissions', permCreated, permSkipped);

  const { updated, unchanged, grantedByRole } = await syncRolePermissions(permissionsByCode);
  summary.record('Roles (permission sync)', updated, unchanged);

  for (const [code, granted] of grantedByRole) {
    logger.info(`  + ${code}: granted ${granted.join(', ')}`);
  }

  return summary;
}

/** Full sequence in dependency order: masters → RBAC → approval matrix → super admin. */
export async function seedAll(): Promise<SeedSummary> {
  const summary = new SeedSummary();

  const { companyId } = await seedMasters(summary);
  await seedRolesAndPermissions(summary);

  const { created: matrixCreated } = await seedApprovalMatrix(companyId);
  summary.record('Approval Matrix', matrixCreated ? 1 : 0, matrixCreated ? 0 : 1);

  const { created: adminCreated } = await seedSuperAdmin(companyId);
  summary.record('Super Admin', adminCreated ? 1 : 0, adminCreated ? 0 : 1);

  return summary;
}

// ---------------------------------------------------------------------------
// Reset — deletes only the specific documents the seeders create (matched
// by the same constants used to create them), never a blanket collection
// drop, so it never touches real data created through the running app.
// ---------------------------------------------------------------------------

export async function resetSeed(): Promise<void> {
  logger.warn('Resetting previously seeded master data...');

  const company = await Company.findOne({ name: COMPANY_SEED.name }).exec();

  if (company) {
    await deleteSeeded(ApprovalMatrix, { company: company._id }, 'Approval Matrix');
    await deleteSeeded(Department, { company: company._id }, 'Departments');
    await deleteSeeded(Branch, { company: company._id, code: BRANCH_SEED.code }, 'Branch');
  }

  if (env.SUPER_ADMIN_EMAIL) {
    await deleteSeeded(User, { email: env.SUPER_ADMIN_EMAIL.toLowerCase() }, 'Super Admin user');
  } else {
    logger.warn('  SUPER_ADMIN_EMAIL not set — skipping Super Admin user reset');
  }

  await deleteSeeded(Role, { code: { $in: ROLES_SEED.map((role) => role.code) } }, 'Roles');
  await deleteSeeded(
    Permission,
    { code: { $in: PERMISSIONS_SEED.map(permissionCode) } },
    'Permissions',
  );
  await deleteSeeded(
    Setting,
    { key: { $in: SETTINGS_SEED.map((setting) => setting.key) } },
    'Settings',
  );
  await deleteSeeded(
    Counter,
    { _id: { $in: COUNTERS_SEED.map((counter) => counter.key) } },
    'Counters',
  );

  if (company) {
    await deleteSeeded(Company, { _id: company._id }, 'Company');
  }

  logger.warn('Reset complete.');
}

// ---------------------------------------------------------------------------
// Post-seed validation — confirms every master-data type is present in the
// expected quantity and that no unique key was duplicated. Read-only.
// ---------------------------------------------------------------------------

export interface ValidationCheck {
  label: string;
  expected: number;
  actual: number;
  ok: boolean;
}

async function countDuplicateKeys(model: Model<unknown>, groupField: string): Promise<number> {
  const pipeline: PipelineStage[] = [
    { $group: { _id: `$${groupField}`, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ];
  const duplicates = await model.aggregate(pipeline).exec();
  return duplicates.length;
}

export async function validateSeed(): Promise<{ ok: boolean; checks: ValidationCheck[] }> {
  const checks: ValidationCheck[] = [];
  const record = (label: string, expected: number, actual: number): void => {
    checks.push({ label, expected, actual, ok: actual === expected });
  };

  record('Company', 1, await Company.countDocuments({ name: COMPANY_SEED.name }));
  record('Branch', 1, await Branch.countDocuments({ code: BRANCH_SEED.code }));
  record(
    'Departments',
    DEPARTMENTS_SEED.length,
    await Department.countDocuments({ code: { $in: DEPARTMENTS_SEED.map((d) => d.code) } }),
  );
  record(
    'Roles',
    ROLES_SEED.length,
    await Role.countDocuments({ code: { $in: ROLES_SEED.map((r) => r.code) } }),
  );
  record(
    'Permissions',
    PERMISSIONS_SEED.length,
    await Permission.countDocuments({ code: { $in: PERMISSIONS_SEED.map(permissionCode) } }),
  );
  record(
    'Settings',
    SETTINGS_SEED.length,
    await Setting.countDocuments({ key: { $in: SETTINGS_SEED.map((s) => s.key) } }),
  );
  record(
    'Counters',
    COUNTERS_SEED.length,
    await Counter.countDocuments({ _id: { $in: COUNTERS_SEED.map((c) => c.key) } }),
  );
  record('Approval Matrix', 1, await ApprovalMatrix.countDocuments({}));
  record(
    'Super Admin',
    env.SUPER_ADMIN_EMAIL ? 1 : 0,
    env.SUPER_ADMIN_EMAIL
      ? await User.countDocuments({ email: env.SUPER_ADMIN_EMAIL.toLowerCase() })
      : 0,
  );

  const duplicateChecks: { label: string; count: number }[] = [
    { label: 'Department codes', count: await countDuplicateKeys(Department, 'code') },
    { label: 'Role codes', count: await countDuplicateKeys(Role, 'code') },
    { label: 'Permission codes', count: await countDuplicateKeys(Permission, 'code') },
    { label: 'Setting keys', count: await countDuplicateKeys(Setting, 'key') },
  ];

  logger.info('');
  logger.info('Validation');
  logger.info('----------');
  for (const check of checks) {
    logger.info(
      `  ${check.ok ? '✓' : '✗'} ${check.label}: expected ${check.expected}, found ${check.actual}`,
    );
  }
  for (const dup of duplicateChecks) {
    logger.info(
      `  ${dup.count === 0 ? '✓' : '✗'} No duplicate ${dup.label} (${dup.count} duplicate group(s))`,
    );
  }
  logger.info('');

  const ok = checks.every((c) => c.ok) && duplicateChecks.every((d) => d.count === 0);
  return { ok, checks };
}
