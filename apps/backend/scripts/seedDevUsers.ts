import bcrypt from 'bcrypt';
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
} from '../src/config/database';
import { env } from '../src/config/env';
import {
  User,
  type IRecruiterProfile,
  type RecruiterStatus,
  type UserRole,
} from '../src/models/User';
import { runSeedAdmin } from './seedAdmin';

const DEV_USER_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DISALLOWED_DEV_PASSWORDS = new Set([
  'password123',
  'password1234',
  'admin123456',
  'adminsecurepassword123',
  'changeme1234',
  '12345678',
  'qwerty123',
]);

export type SeedAccountStatus = 'created' | 'already_exists';

export interface SeedDevAccountSummary {
  role: UserRole;
  email: string;
  status: SeedAccountStatus;
  recruiterStatus?: RecruiterStatus | null;
}

export interface SeedDevUsersOptions {
  nodeEnv?: string;
  studentEmail?: string;
  studentFullName?: string;
  recruiterEmail?: string;
  recruiterFullName?: string;
  recruiterCompanyName?: string;
  recruiterStatus?: 'pending' | 'approved';
  adminEmail?: string;
  adminPassword?: string;
  adminFullName?: string;
  seedPassword?: string;
  skipConnect?: boolean;
}

export interface SeedDevUsersResult {
  accounts: SeedDevAccountSummary[];
}

interface EnsureUserParams {
  role: Exclude<UserRole, 'admin'>;
  email: string;
  fullName: string;
  password: string;
  recruiterStatus?: RecruiterStatus;
  recruiterProfile?: IRecruiterProfile;
}

function validateNonAdminPassword(password: string): void {
  if (
    !password ||
    !DEV_USER_PASSWORD_REGEX.test(password) ||
    DISALLOWED_DEV_PASSWORDS.has(password.toLowerCase())
  ) {
    throw new Error(
      'DEV_SEED_PASSWORD must be 8-72 characters with at least one uppercase letter, one lowercase letter, one digit, and cannot be a common placeholder.',
    );
  }
}

function parseRecruiterStatus(rawStatus: string | undefined): 'pending' | 'approved' {
  const normalized = (rawStatus ?? 'approved').trim().toLowerCase();
  if (normalized === 'approved' || normalized === 'pending') {
    return normalized;
  }
  throw new Error(
    'DEV_RECRUITER_STATUS must be either "approved" or "pending".',
  );
}

async function ensureDevUser(
  params: EnsureUserParams,
): Promise<SeedDevAccountSummary> {
  const existingUser = await User.findOne({ email: params.email });

  if (existingUser) {
    if (existingUser.role !== params.role) {
      throw new Error(
        `Cannot seed ${params.role}: existing account for ${params.email} has role "${existingUser.role}".`,
      );
    }

    console.info(
      `[seedDevUsers] ${params.role} account already exists for ${params.email}.`,
    );
    return {
      role: params.role,
      email: params.email,
      status: 'already_exists',
      recruiterStatus: existingUser.recruiterStatus,
    };
  }

  const passwordHash = await bcrypt.hash(params.password, env.bcryptSaltRounds);

  const created = await User.create({
    fullName: params.fullName,
    email: params.email,
    passwordHash,
    role: params.role,
    accountStatus: 'active',
    recruiterStatus:
      params.role === 'recruiter' ? (params.recruiterStatus ?? 'approved') : null,
    recruiterProfile:
      params.role === 'recruiter' ? params.recruiterProfile : undefined,
    tokenVersion: 0,
  });

  console.info(
    `[seedDevUsers] Created ${params.role} account: ${created.email} (ID: ${created._id})`,
  );

  return {
    role: params.role,
    email: created.email,
    status: 'created',
    recruiterStatus: created.recruiterStatus,
  };
}

export async function runSeedDevUsers(
  options: SeedDevUsersOptions = {},
): Promise<SeedDevUsersResult> {
  const activeNodeEnv = (options.nodeEnv ?? env.nodeEnv).trim().toLowerCase();
  if (activeNodeEnv === 'production') {
    throw new Error(
      'Refusing to run dev user seed in production (NODE_ENV=production). Use seed:admin instead.',
    );
  }

  const studentEmail = (
    options.studentEmail ??
    process.env.DEV_STUDENT_EMAIL ??
    ''
  )
    .trim()
    .toLowerCase();
  const studentFullName = (
    options.studentFullName ??
    process.env.DEV_STUDENT_FULL_NAME ??
    'Development Student'
  ).trim();

  const recruiterEmail = (
    options.recruiterEmail ??
    process.env.DEV_RECRUITER_EMAIL ??
    ''
  )
    .trim()
    .toLowerCase();
  const recruiterFullName = (
    options.recruiterFullName ??
    process.env.DEV_RECRUITER_FULL_NAME ??
    'Development Recruiter'
  ).trim();
  const recruiterCompanyName = (
    options.recruiterCompanyName ??
    process.env.DEV_RECRUITER_COMPANY ??
    'Job Seeker Demo Corp'
  ).trim();
  const recruiterStatus = parseRecruiterStatus(
    options.recruiterStatus ?? process.env.DEV_RECRUITER_STATUS,
  );

  const adminEmail = (options.adminEmail ?? env.adminEmail ?? '')
    .trim()
    .toLowerCase();
  const adminPassword = (options.adminPassword ?? env.adminPassword ?? '').trim();
  const adminFullName = (
    options.adminFullName ??
    env.adminFullName ??
    'System Administrator'
  ).trim();

  const devSeedPassword = (
    options.seedPassword ??
    process.env.DEV_SEED_PASSWORD ??
    ''
  ).trim();

  if (!studentEmail || !EMAIL_REGEX.test(studentEmail)) {
    throw new Error(
      'DEV_STUDENT_EMAIL must be explicitly set to a valid email address before running seed:dev.',
    );
  }

  if (!recruiterEmail || !EMAIL_REGEX.test(recruiterEmail)) {
    throw new Error(
      'DEV_RECRUITER_EMAIL must be explicitly set to a valid email address before running seed:dev.',
    );
  }

  if (!adminEmail || !EMAIL_REGEX.test(adminEmail)) {
    throw new Error(
      'ADMIN_EMAIL must be explicitly set to a valid email address before running seed:dev.',
    );
  }

  if (new Set([studentEmail, recruiterEmail, adminEmail]).size !== 3) {
    throw new Error(
      'Each seeded role (student, recruiter, admin) must use a distinct email address because User.email is unique across roles.',
    );
  }

  if (studentFullName.length < 2 || studentFullName.length > 100) {
    throw new Error('DEV_STUDENT_FULL_NAME must be between 2 and 100 characters.');
  }

  if (recruiterFullName.length < 2 || recruiterFullName.length > 100) {
    throw new Error(
      'DEV_RECRUITER_FULL_NAME must be between 2 and 100 characters.',
    );
  }

  if (recruiterCompanyName.length < 2 || recruiterCompanyName.length > 120) {
    throw new Error(
      'DEV_RECRUITER_COMPANY must be between 2 and 120 characters.',
    );
  }

  validateNonAdminPassword(devSeedPassword);

  if (!options.skipConnect) {
    console.info('[seedDevUsers] Connecting to database...');
    await connectDatabase();
  }

  if (!isDatabaseConnected()) {
    throw new Error(
      'Database connection not established. Configure MONGODB_URI (and allow your IP in MongoDB Atlas Network Access) before running seed:dev.',
    );
  }

  try {
    const adminResult = await runSeedAdmin({
      email: adminEmail,
      password: adminPassword,
      fullName: adminFullName,
      skipConnect: true,
    });

    const studentSummary = await ensureDevUser({
      role: 'job_seeker',
      email: studentEmail,
      fullName: studentFullName,
      password: devSeedPassword,
    });

    const recruiterSummary = await ensureDevUser({
      role: 'recruiter',
      email: recruiterEmail,
      fullName: recruiterFullName,
      password: devSeedPassword,
      recruiterStatus,
      recruiterProfile: {
        companyName: recruiterCompanyName,
        designation: 'Talent Acquisition Lead',
      },
    });

    return {
      accounts: [
        studentSummary,
        recruiterSummary,
        {
          role: 'admin',
          email: adminResult.email,
          status: adminResult.status,
          recruiterStatus: null,
        },
      ],
    };
  } finally {
    if (!options.skipConnect) {
      await disconnectDatabase();
    }
  }
}

if (require.main === module) {
  runSeedDevUsers()
    .then(() => {
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error(
        '[seedDevUsers] Failed to seed development accounts:',
        error instanceof Error ? error.message : error,
      );
      process.exit(1);
    });
}
