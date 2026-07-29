import type { HydratedDocument } from 'mongoose';
import { Permission, type IPermission } from '@modules/auth';
import { PERMISSIONS_SEED, permissionCode } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

export async function seedPermissions(): Promise<{
  permissionsByCode: Map<string, HydratedDocument<IPermission>>;
  created: number;
  skipped: number;
}> {
  const permissionsByCode = new Map<string, HydratedDocument<IPermission>>();
  let created = 0;
  let skipped = 0;

  for (const def of PERMISSIONS_SEED) {
    const code = permissionCode(def);
    // `code` is derived automatically by the model's own pre('validate')
    // hook from module+action — never passed in directly.
    // See the identical note in company.seeder.ts re: explicit type argument.
    const result = await ensureExists<IPermission>(
      Permission,
      { code },
      () =>
        Permission.create({ module: def.module, action: def.action, description: def.description }),
      `Permission "${code}"`,
    );
    permissionsByCode.set(code, result.document);
    if (result.created) created += 1;
    else skipped += 1;
  }

  return { permissionsByCode, created, skipped };
}
