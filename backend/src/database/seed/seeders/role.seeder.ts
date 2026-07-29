import type { HydratedDocument, Types } from 'mongoose';
import { Role, type IPermission, type IRole } from '@modules/auth';
import { ALL_PERMISSIONS, ROLES_SEED, ROLE_PERMISSION_MAP } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

export async function seedRoles(
  permissionsByCode: Map<string, HydratedDocument<IPermission>>,
): Promise<{
  rolesByCode: Map<string, HydratedDocument<IRole>>;
  created: number;
  skipped: number;
}> {
  const rolesByCode = new Map<string, HydratedDocument<IRole>>();
  let created = 0;
  let skipped = 0;

  const allPermissionIds: Types.ObjectId[] = [...permissionsByCode.values()].map(
    (permission) => permission._id,
  );

  for (const def of ROLES_SEED) {
    const mapping = ROLE_PERMISSION_MAP[def.code];
    const permissionIds =
      mapping === ALL_PERMISSIONS
        ? allPermissionIds
        : mapping.map((code) => {
            const permission = permissionsByCode.get(code);
            if (!permission) {
              throw new Error(
                `Role "${def.code}" references unknown permission code "${code}" — check seedConstants.ts`,
              );
            }
            return permission._id;
          });

    // Idempotent by design: an already-existing role's `permissions` are
    // NOT refreshed on re-run (see backend/SEEDING.md) — "already
    // present" means skip, not upsert.
    // See the identical note in company.seeder.ts re: explicit type argument.
    const result = await ensureExists<IRole>(
      Role,
      { code: def.code },
      () =>
        Role.create({
          name: def.name,
          code: def.code,
          description: def.description,
          permissions: permissionIds,
          isSystemRole: true,
        }),
      `Role "${def.name}"`,
    );
    rolesByCode.set(def.code, result.document);
    if (result.created) created += 1;
    else skipped += 1;
  }

  return { rolesByCode, created, skipped };
}

/**
 * Additive-only counterpart to `seedRoles`'s "already present means skip"
 * rule: for every already-existing role, grants any permission that
 * `ROLE_PERMISSION_MAP` now maps to it but the stored document doesn't
 * have yet (e.g. a permission added to the mapping after that role was
 * first seeded). Never removes a permission the role already has, even
 * if it's no longer in the mapping — that's a manual, deliberate action
 * (see `SEEDING.md`), not something a sync should do silently.
 */
export async function syncRolePermissions(
  permissionsByCode: Map<string, HydratedDocument<IPermission>>,
): Promise<{ updated: number; unchanged: number; grantedByRole: Map<string, string[]> }> {
  const allPermissionIds: Types.ObjectId[] = [...permissionsByCode.values()].map(
    (permission) => permission._id,
  );

  let updated = 0;
  let unchanged = 0;
  const grantedByRole = new Map<string, string[]>();

  for (const def of ROLES_SEED) {
    const role = await Role.findOne({ code: def.code }).exec();
    if (!role) continue;

    const mapping = ROLE_PERMISSION_MAP[def.code];
    const expectedIds = mapping === ALL_PERMISSIONS ? allPermissionIds : mapping.map((code) => {
      const permission = permissionsByCode.get(code);
      if (!permission) {
        throw new Error(
          `Role "${def.code}" references unknown permission code "${code}" — check seedConstants.ts`,
        );
      }
      return permission._id;
    });

    const existingIds = new Set(role.permissions.map((id) => id.toString()));
    const missing = expectedIds.filter((id) => !existingIds.has(id.toString()));

    if (missing.length === 0) {
      unchanged += 1;
      continue;
    }

    role.permissions.push(...missing);
    await role.save();
    updated += 1;

    const codeByIdString = new Map(
      [...permissionsByCode.entries()].map(([code, permission]) => [permission._id.toString(), code]),
    );
    grantedByRole.set(
      def.code,
      missing.map((id) => codeByIdString.get(id.toString()) ?? id.toString()),
    );
  }

  return { updated, unchanged, grantedByRole };
}
