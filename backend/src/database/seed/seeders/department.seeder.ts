import type { HydratedDocument, Types } from 'mongoose';
import { Department, type IDepartment } from '@modules/departments';
import { DEPARTMENTS_SEED } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

export async function seedDepartments(
  companyId: Types.ObjectId,
  branchId: Types.ObjectId,
): Promise<{ departments: HydratedDocument<IDepartment>[]; created: number; skipped: number }> {
  const departments: HydratedDocument<IDepartment>[] = [];
  let created = 0;
  let skipped = 0;

  for (const dept of DEPARTMENTS_SEED) {
    // See the identical note in company.seeder.ts re: explicit type argument.
    const result = await ensureExists<IDepartment>(
      Department,
      { company: companyId, code: dept.code },
      () =>
        Department.create({
          company: companyId,
          branch: branchId,
          name: dept.name,
          code: dept.code,
          description: dept.description,
        }),
      `Department "${dept.name}"`,
    );
    departments.push(result.document);
    if (result.created) created += 1;
    else skipped += 1;
  }

  return { departments, created, skipped };
}
