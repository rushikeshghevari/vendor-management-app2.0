import path from 'node:path';
import { config } from 'dotenv';

// Runs before any test file's imports, so `config/env.ts` sees these
// values when it parses `process.env` at import time.
config({ path: path.resolve(__dirname, '../../.env.test') });
