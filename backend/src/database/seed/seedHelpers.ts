// Mongoose 9 renamed `FilterQuery` to `QueryFilter`.
import type { HydratedDocument, Model, QueryFilter } from 'mongoose';
import { logger } from '@shared/logger';

/** Throws with a clear, actionable message instead of letting `undefined` silently flow into a bcrypt hash or a document field. */
export function requireEnv(name: string, value: string | undefined): string {
  if (!value || value.trim().length === 0) {
    throw new Error(
      `Missing required environment variable "${name}". Set it in backend/.env before running the seed — see backend/SEEDING.md.`,
    );
  }
  return value;
}

export interface EnsureResult<T> {
  created: boolean;
  document: HydratedDocument<T>;
}

/**
 * The core idempotency primitive every seeder uses: look up by `filter`;
 * if found, skip and return the existing document — "already present"
 * means leave it alone, never upsert/overwrite; if not found, run
 * `createFn` to create it.
 */
export async function ensureExists<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  createFn: () => Promise<HydratedDocument<T>>,
  label: string,
): Promise<EnsureResult<T>> {
  const existing = await model.findOne(filter).exec();

  if (existing) {
    logger.info(`  ↷ already exists — ${label}`);
    return { created: false, document: existing };
  }

  const document = await createFn();
  logger.info(`  ✓ created — ${label}`);
  return { created: true, document };
}

/** Used only by `seed:reset` — deletes documents matching `filter` and returns how many were removed. Never a blanket collection drop. */
export async function deleteSeeded<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  label: string,
): Promise<number> {
  const result = await model.deleteMany(filter).exec();
  if (result.deletedCount > 0) {
    logger.info(`  ✗ removed ${result.deletedCount} — ${label}`);
  }
  return result.deletedCount;
}

/** Accumulates created/skipped counts across a seed run for the final summary report. */
export class SeedSummary {
  private readonly rows: { label: string; created: number; skipped: number }[] = [];

  record(label: string, created: number, skipped: number): void {
    this.rows.push({ label, created, skipped });
  }

  print(): void {
    logger.info('');
    logger.info('Seed summary');
    logger.info('------------');
    for (const row of this.rows) {
      logger.info(
        `  ${row.label.padEnd(28)} created: ${row.created}   already present: ${row.skipped}`,
      );
    }
    logger.info('');
  }

  get totalCreated(): number {
    return this.rows.reduce((sum, row) => sum + row.created, 0);
  }
}

/** Wraps a seed step with consistent start/finish logging. */
export async function step<T>(label: string, fn: () => Promise<T>): Promise<T> {
  logger.info(`→ ${label}`);
  const result = await fn();
  return result;
}
