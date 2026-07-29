import type { HydratedDocument, Types } from 'mongoose';
import { Branch, type IBranch } from '@modules/departments';
import { BRANCH_SEED } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

export async function seedBranch(
  companyId: Types.ObjectId,
): Promise<{ branch: HydratedDocument<IBranch>; created: boolean }> {
  // See the identical note in company.seeder.ts re: explicit type argument.
  const { created, document } = await ensureExists<IBranch>(
    Branch,
    { company: companyId, code: BRANCH_SEED.code },
    () => Branch.create({ ...BRANCH_SEED, company: companyId }),
    `Branch "${BRANCH_SEED.name}"`,
  );

  return { branch: document, created };
}
