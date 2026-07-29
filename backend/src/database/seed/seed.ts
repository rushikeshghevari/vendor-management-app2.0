import { connectDB, disconnectDB } from '@config/db';
import { logger } from '@shared/logger';
import {
  resetSeed,
  seedAll,
  seedMasters,
  seedPermissionsOnly,
  seedRolesAndPermissions,
  syncPermissions,
  validateSeed,
} from './seedRunner';
import type { SeedSummary } from './seedHelpers';

type SeedMode = 'full' | 'reset' | 'masters' | 'roles' | 'permissions' | 'sync-permissions';
const SEED_MODES: SeedMode[] = ['full', 'reset', 'masters', 'roles', 'permissions', 'sync-permissions'];

function parseMode(): SeedMode {
  const arg = process.argv.find((value) => value.startsWith('--mode='));
  const mode = arg ? arg.slice('--mode='.length) : 'full';

  if (!SEED_MODES.includes(mode as SeedMode)) {
    throw new Error(`Unknown seed mode "${mode}". Expected one of: ${SEED_MODES.join(', ')}.`);
  }

  return mode as SeedMode;
}

async function run(): Promise<void> {
  const mode = parseMode();

  logger.info(`Connecting to MongoDB (mode: ${mode})...`);
  await connectDB();

  try {
    let summary: SeedSummary;

    switch (mode) {
      case 'full':
        summary = await seedAll();
        break;
      case 'reset':
        await resetSeed();
        summary = await seedAll();
        break;
      case 'masters':
        summary = (await seedMasters()).summary;
        break;
      case 'roles':
        summary = await seedRolesAndPermissions();
        break;
      case 'permissions':
        summary = await seedPermissionsOnly();
        break;
      case 'sync-permissions':
        summary = await syncPermissions();
        break;
      default:
        throw new Error(`Unhandled seed mode "${mode as string}"`);
    }

    summary.print();

    // Full-system validation only makes sense once every master-data type
    // is expected to exist — a partial run (masters/roles/permissions)
    // reports its own summary instead of failing on the pieces it was
    // never asked to seed.
    if (mode === 'full' || mode === 'reset') {
      const { ok } = await validateSeed();
      if (!ok) {
        logger.error('❌ Seed validation failed — see the checks above.');
        process.exitCode = 1;
        return;
      }
    }

    logger.info(`✅ Seed (${mode}) completed successfully.`);
  } finally {
    await disconnectDB();
  }
}

run().catch((error: unknown) => {
  logger.error('❌ Seed failed', { error });
  process.exitCode = 1;
});
