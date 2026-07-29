import type { Types } from 'mongoose';
import { ApprovalMatrix } from '@modules/director';
import { toDecimal128 } from '@shared/helpers';
import { APPROVAL_MATRIX_SEED } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

/**
 * One starter tier, company-wide, no directors/CEO assigned yet — Super
 * Admin fills those in (and can add further tiers) once real director/CEO
 * accounts exist. See DATABASE_ARCHITECTURE.md §6.
 */
export async function seedApprovalMatrix(companyId: Types.ObjectId): Promise<{ created: boolean }> {
  const { created } = await ensureExists(
    ApprovalMatrix,
    { company: companyId, branch: null, department: null },
    () =>
      ApprovalMatrix.create({
        company: companyId,
        branch: null,
        department: null,
        director1: null,
        director2: null,
        ceo: null,
        minAmount: toDecimal128(APPROVAL_MATRIX_SEED.minAmount),
        maxAmount:
          APPROVAL_MATRIX_SEED.maxAmount === null
            ? null
            : toDecimal128(APPROVAL_MATRIX_SEED.maxAmount),
        priority: APPROVAL_MATRIX_SEED.priority,
        currency: APPROVAL_MATRIX_SEED.currency,
      }),
    'Default approval matrix (company-wide, all amounts)',
  );

  return { created };
}
