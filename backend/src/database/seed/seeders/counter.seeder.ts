import { Counter } from '@shared/database';
import { COUNTERS_SEED } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

export async function seedCounters(): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;

  for (const def of COUNTERS_SEED) {
    const result = await ensureExists(
      Counter,
      { _id: def.key },
      () =>
        Counter.create({
          _id: def.key,
          prefix: def.key,
          seq: 0,
          yearWise: def.yearWise,
          currentYear: null,
          lastGeneratedNumber: null,
        }),
      `Counter "${def.key}"`,
    );
    if (result.created) created += 1;
    else skipped += 1;
  }

  return { created, skipped };
}
