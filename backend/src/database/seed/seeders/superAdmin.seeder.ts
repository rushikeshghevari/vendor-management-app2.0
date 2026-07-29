import bcrypt from 'bcrypt';
import type { Types } from 'mongoose';
import { env } from '@config/env';
import { Role as RoleCode } from '@shared/constants';
import { Role } from '@modules/auth';
import { User } from '@modules/users';
import { SUPER_ADMIN_SEED } from '../seedConstants';
import { ensureExists, requireEnv } from '../seedHelpers';

/**
 * Creates the one bootstrap account every other user is eventually
 * created by. Password is hashed with bcrypt and never logged or
 * hardcoded — it must come from SUPER_ADMIN_PASSWORD, and the seed fails
 * loudly if that (or SUPER_ADMIN_EMAIL) isn't set.
 */
export async function seedSuperAdmin(companyId: Types.ObjectId): Promise<{ created: boolean }> {
  const email = requireEnv('SUPER_ADMIN_EMAIL', env.SUPER_ADMIN_EMAIL).toLowerCase();
  const password = requireEnv('SUPER_ADMIN_PASSWORD', env.SUPER_ADMIN_PASSWORD);

  const superAdminRole = await Role.findOne({ code: RoleCode.SuperAdmin }).exec();
  if (!superAdminRole) {
    throw new Error(
      'Super Admin role not found — seed roles (npm run seed:roles) before seeding the Super Admin user.',
    );
  }

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

  const { created } = await ensureExists(
    User,
    { email },
    () =>
      User.create({
        company: companyId,
        firstName: SUPER_ADMIN_SEED.firstName,
        lastName: SUPER_ADMIN_SEED.lastName,
        email,
        phone: SUPER_ADMIN_SEED.phone,
        passwordHash,
        role: superAdminRole._id,
        department: null,
        branch: null,
        isEmailVerified: SUPER_ADMIN_SEED.isEmailVerified,
      }),
    `Super Admin user "${email}"`,
  );

  return { created };
}
