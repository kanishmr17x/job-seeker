import bcrypt from 'bcrypt';
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
} from '../src/config/database';
import { env } from '../src/config/env';
import { User } from '../src/models/User';

const STRONG_ADMIN_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12,72}$/;
const DISALLOWED_PLACEHOLDER_PASSWORDS = new Set([
  'adminsecurepassword123',
  'password123',
  'admin123456',
  'changeme1234',
]);

export interface SeedAdminOptions {
  email?: string;
  password?: string;
  fullName?: string;
  skipConnect?: boolean;
}

export interface SeedAdminResult {
  status: 'created' | 'already_exists';
  email: string;
}

export async function runSeedAdmin(
  options: SeedAdminOptions = {},
): Promise<SeedAdminResult> {
  const adminEmail = (options.email ?? env.adminEmail ?? '').trim().toLowerCase();
  const adminPassword = (options.password ?? env.adminPassword ?? '').trim();
  const adminFullName = (
    options.fullName ??
    env.adminFullName ??
    'System Administrator'
  ).trim();

  if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error(
      'ADMIN_EMAIL must be explicitly set to a valid email address before running seed:admin.',
    );
  }

  if (
    !adminPassword ||
    !STRONG_ADMIN_PASSWORD_REGEX.test(adminPassword) ||
    DISALLOWED_PLACEHOLDER_PASSWORDS.has(adminPassword.toLowerCase())
  ) {
    throw new Error(
      'ADMIN_PASSWORD must be explicitly set (12-72 chars, uppercase, lowercase, digit, and non-default).',
    );
  }

  if (adminFullName.length < 2 || adminFullName.length > 100) {
    throw new Error('ADMIN_FULL_NAME must be between 2 and 100 characters.');
  }

  if (!options.skipConnect) {
    console.info('[seedAdmin] Connecting to database...');
    await connectDatabase();
  }

  if (!isDatabaseConnected()) {
    throw new Error(
      'Database connection not established. Configure MONGODB_URI in apps/backend/.env before running this script.',
    );
  }

  try {
    const existingUser = await User.findOne({ email: adminEmail });

    if (existingUser) {
      if (existingUser.role !== 'admin') {
        throw new Error(
          `Cannot seed admin: non-admin account already exists for ${adminEmail}.`,
        );
      }
      console.info(`[seedAdmin] Admin account already exists for ${adminEmail}.`);
      return { status: 'already_exists', email: adminEmail };
    }

    const passwordHash = await bcrypt.hash(adminPassword, env.bcryptSaltRounds);

    const admin = await User.create({
      fullName: adminFullName,
      email: adminEmail,
      passwordHash,
      role: 'admin',
      accountStatus: 'active',
      recruiterStatus: null,
      tokenVersion: 0,
    });

    console.info(
      `[seedAdmin] Admin account created successfully: ${admin.email} (ID: ${admin._id})`,
    );
    return { status: 'created', email: admin.email };
  } finally {
    if (!options.skipConnect) {
      await disconnectDatabase();
    }
  }
}

if (require.main === module) {
  runSeedAdmin()
    .then(() => {
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error(
        '[seedAdmin] Failed to seed admin account:',
        error instanceof Error ? error.message : error,
      );
      process.exit(1);
    });
}
