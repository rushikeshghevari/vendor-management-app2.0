import type { HydratedDocument } from 'mongoose';
import { Company, type ICompany } from '@modules/departments';
import { COMPANY_SEED } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

export async function seedCompany(): Promise<{
  company: HydratedDocument<ICompany>;
  created: boolean;
}> {
  // Explicit type argument — with three separate inference sites (model,
  // filter, createFn), leaving T to be inferred sometimes lands on `any`
  // for the whole call under Mongoose 9's types; passing it explicitly
  // sidesteps that outright rather than working around the symptom.
  const { created, document } = await ensureExists<ICompany>(
    Company,
    { name: COMPANY_SEED.name },
    () => Company.create({ ...COMPANY_SEED }),
    `Company "${COMPANY_SEED.name}"`,
  );

  return { company: document, created };
}
