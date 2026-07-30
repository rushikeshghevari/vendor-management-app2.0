import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

loadDotenv();

/**
 * Schema for every environment variable the API depends on. Fail fast at
 * boot if something required is missing or malformed, rather than
 * discovering it mid-request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_URL: z.url().default('http://localhost:5000'),
  API_PREFIX: z.string().default('/api/v1'),
  CLIENT_URL: z.url().default('http://localhost:8081'),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),

  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(1, 'JWT_REFRESH_SECRET is required'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

  BCRYPT_SALT_ROUNDS: z.coerce.number().int().positive().default(12),

  UPLOAD_PATH: z.string().default('uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().int().positive().default(10),

  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('debug'),

  SWAGGER_ENABLED: z.coerce.boolean().default(true),

  // ---- Firebase Cloud Messaging (push notifications) ----
  // All optional: `FirebaseService` (shared/firebase) checks for these at
  // construction time and stays in a "not configured" state (logging
  // instead of sending) when any are missing, the same fallback pattern
  // `shared/email/email.provider.ts` already uses — so the API boots and
  // every other feature works in an environment with no Firebase project
  // set up yet. `FIREBASE_PRIVATE_KEY` is the PEM string from the service
  // account JSON with literal `\n` sequences (as stored in `.env`, which
  // can't hold real newlines) — `FirebaseService` un-escapes them.
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.email().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),

  // ---- AI-assisted quotation extraction (shared/ai) ----
  // Same optional/null-safe pattern as Firebase above: `AI_PROVIDER`
  // picks which concrete provider `AIExtractionService` resolves to
  // (`gemini` or `openai`), and only that provider's own API key needs to
  // actually be set — the other stays unconfigured. With neither key set,
  // `resolveAiProvider()` returns `null` and the quotation workflow simply
  // has no AI step to offer; manual entry keeps working regardless (see
  // "AI must never be mandatory" in the feature brief).
  AI_PROVIDER: z.enum(['gemini', 'openai']).optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),

  // ---- Database seeding (backend/src/database/seed) ----
  // Optional here (the server itself never reads these) so `npm run dev`
  // doesn't demand seed-only configuration. The seed script enforces its
  // own stricter requirement — see seedHelpers.ts `requireEnv` — so a
  // missing password fails the seed loudly rather than falling back to
  // a hardcoded default.
  SUPER_ADMIN_EMAIL: z.email().optional(),
  SUPER_ADMIN_PASSWORD: z.string().min(8).optional(),
  SUPER_ADMIN_FIRST_NAME: z.string().optional(),
  SUPER_ADMIN_LAST_NAME: z.string().optional(),
  SUPER_ADMIN_PHONE: z.string().optional(),
  COMPANY_NAME: z.string().optional(),
  COMPANY_LEGAL_NAME: z.string().optional(),
  COMPANY_GSTIN: z.string().optional(),
  COMPANY_PAN: z.string().optional(),
  COMPANY_EMAIL: z.email().optional(),
  COMPANY_PHONE: z.string().optional(),

  // ---- SMTP (outbound email) ----
  // Same optional/"unconfigured until set" pattern as Firebase/AI above —
  // `shared/email/email.provider.ts` stays `null` (nothing sends, delivery
  // is recorded as skipped) until every one of these is present.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.coerce.boolean().default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    throw new Error(
      'Invalid environment configuration. Check your .env file against .env.example.',
    );
  }

  return parsed.data;
}

export const env = parseEnv();
