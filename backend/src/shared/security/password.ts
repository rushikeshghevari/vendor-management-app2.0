import bcrypt from 'bcrypt';
import { env } from '@config/env';

/** Hashes a plaintext password with bcrypt, using the configured salt rounds — the same pattern `superAdmin.seeder.ts` already uses inline. */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_SALT_ROUNDS);
}

/** Compares a plaintext password against a bcrypt hash. */
export async function comparePassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
