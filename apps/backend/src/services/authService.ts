import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env';
import { Session } from '../models/Session';
import { User, type IUser, type UserDocument } from '../models/User';
import { AppError } from '../utils/AppError';
import {
  generateOpaqueRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from '../utils/tokens';
import type { LoginInput, RegisterInput } from '../validators/authValidators';

// Precomputed dummy bcrypt hash to ensure constant-time response latency on unknown email logins
const DUMMY_BCRYPT_HASH =
  '$2b$12$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export interface SafeUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  accountStatus: string;
  recruiterStatus: string | null;
  recruiterProfile?: {
    companyName: string;
    companyWebsite?: string;
    designation?: string;
  };
  recruiterApproval?: {
    reviewedAt?: Date | null;
    rejectionReason?: string | null;
  };
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthResult {
  user: SafeUser;
  accessToken: string;
  rawRefreshToken: string;
}

export interface RequestMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export function sanitizeUser(user: UserDocument | IUser & { _id: { toString(): string } }): SafeUser {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    accountStatus: user.accountStatus,
    recruiterStatus: user.recruiterStatus,
    recruiterProfile:
      user.role === 'recruiter' && user.recruiterProfile
        ? {
            companyName: user.recruiterProfile.companyName,
            companyWebsite: user.recruiterProfile.companyWebsite,
            designation: user.recruiterProfile.designation,
          }
        : undefined,
    recruiterApproval:
      user.role === 'recruiter' && user.recruiterApproval
        ? {
            reviewedAt: user.recruiterApproval.reviewedAt,
            rejectionReason: user.recruiterApproval.rejectionReason,
          }
        : undefined,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function registerUser(
  input: RegisterInput,
  metadata: RequestMetadata = {},
): Promise<AuthResult> {
  const existingUser = await User.findOne({ email: input.email });
  if (existingUser) {
    throw new AppError(
      'An account with this email address already exists.',
      409,
      'EMAIL_ALREADY_EXISTS',
    );
  }

  const passwordHash = await bcrypt.hash(input.password, env.bcryptSaltRounds);

  const user = await User.create({
    fullName: input.fullName,
    email: input.email,
    passwordHash,
    role: input.role,
    accountStatus: 'active',
    recruiterStatus: input.role === 'recruiter' ? 'pending' : null,
    recruiterProfile:
      input.role === 'recruiter'
        ? {
            companyName: input.companyName,
            companyWebsite: input.companyWebsite || undefined,
            designation: input.designation || undefined,
          }
        : undefined,
    tokenVersion: 0,
  });

  const familyId = crypto.randomUUID();
  const rawRefreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  );

  const session = await Session.create({
    userId: user._id,
    familyId,
    tokenHash,
    status: 'active',
    familyCreatedAt: now,
    expiresAt,
    userAgent: metadata.userAgent || '',
    ipAddress: metadata.ipAddress || '',
  });

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    sid: session._id.toString(),
    tv: user.tokenVersion,
  });

  return {
    user: sanitizeUser(user),
    accessToken,
    rawRefreshToken,
  };
}

export async function loginUser(
  input: LoginInput,
  metadata: RequestMetadata = {},
): Promise<AuthResult> {
  const user = await User.findOne({ email: input.email }).select(
    '+passwordHash +tokenVersion +accountStatus +recruiterStatus',
  );

  if (!user) {
    await bcrypt.compare(input.password, DUMMY_BCRYPT_HASH);
    throw new AppError(
      'Invalid email address or password.',
      401,
      'INVALID_CREDENTIALS',
    );
  }

  const isPasswordValid = await bcrypt.compare(
    input.password,
    user.passwordHash,
  );

  if (!isPasswordValid) {
    throw new AppError(
      'Invalid email address or password.',
      401,
      'INVALID_CREDENTIALS',
    );
  }

  if (user.accountStatus === 'suspended') {
    throw new AppError(
      'Your account has been suspended. Please contact support.',
      403,
      'ACCOUNT_SUSPENDED',
    );
  }

  if (user.accountStatus === 'disabled') {
    throw new AppError(
      'Your account has been disabled.',
      403,
      'ACCOUNT_DISABLED',
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const familyId = crypto.randomUUID();
  const rawRefreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  );

  const session = await Session.create({
    userId: user._id,
    familyId,
    tokenHash,
    status: 'active',
    familyCreatedAt: now,
    expiresAt,
    userAgent: metadata.userAgent || '',
    ipAddress: metadata.ipAddress || '',
  });

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    sid: session._id.toString(),
    tv: user.tokenVersion,
  });

  return {
    user: sanitizeUser(user),
    accessToken,
    rawRefreshToken,
  };
}

export async function refreshUserSession(
  rawRefreshToken: string,
  metadata: RequestMetadata = {},
): Promise<AuthResult> {
  if (!rawRefreshToken || rawRefreshToken.trim().length === 0) {
    throw new AppError(
      'Refresh token is required.',
      401,
      'REFRESH_TOKEN_MISSING',
    );
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);
  const session = await Session.findOne({ tokenHash });

  if (!session) {
    throw new AppError(
      'Invalid or unrecognized refresh token.',
      401,
      'INVALID_REFRESH_TOKEN',
    );
  }

  const now = new Date();

  // Reuse Detection: If token was already rotated or revoked, compromise is detected
  if (session.status === 'rotated' || session.status === 'revoked') {
    await Session.updateMany(
      { familyId: session.familyId },
      {
        status: 'revoked',
        revokedAt: now,
        revokedReason: 'reuse_detected',
      },
    );

    throw new AppError(
      'Refresh token reuse detected. All active sessions for this device have been revoked for your security.',
      401,
      'SESSION_COMPROMISED',
    );
  }

  // Expiration check: either session expiry or absolute family lifetime limit (30 days)
  const maxFamilyLifetime = new Date(
    session.familyCreatedAt.getTime() +
      env.refreshTokenFamilyMaxDays * 24 * 60 * 60 * 1000,
  );

  if (session.expiresAt <= now || now > maxFamilyLifetime) {
    session.status = 'revoked';
    session.revokedAt = now;
    session.revokedReason = 'expired';
    await session.save();

    throw new AppError(
      'Refresh token has expired. Please log in again.',
      401,
      'REFRESH_TOKEN_EXPIRED',
    );
  }

  // Verify account state
  const user = await User.findById(session.userId).select(
    '+accountStatus +tokenVersion +recruiterStatus',
  );

  if (!user || user.accountStatus !== 'active') {
    await Session.updateMany(
      { userId: session.userId },
      {
        status: 'revoked',
        revokedAt: now,
        revokedReason: 'account_suspended',
      },
    );

    throw new AppError(
      user?.accountStatus === 'disabled'
        ? 'Your account has been disabled.'
        : 'Your account has been suspended. Please contact support.',
      403,
      user?.accountStatus === 'disabled'
        ? 'ACCOUNT_DISABLED'
        : 'ACCOUNT_SUSPENDED',
    );
  }

  // Atomic rotation: transition existing session from active to rotated
  const previousSession = await Session.findOneAndUpdate(
    { _id: session._id, status: 'active' },
    { status: 'rotated', usedAt: now },
    { new: false },
  );

  if (!previousSession) {
    // Concurrent request already rotated this session
    await Session.updateMany(
      { familyId: session.familyId },
      {
        status: 'revoked',
        revokedAt: now,
        revokedReason: 'reuse_detected',
      },
    );

    throw new AppError(
      'Concurrent refresh conflict detected.',
      401,
      'SESSION_COMPROMISED',
    );
  }

  // Issue new session in the same family
  const newRawRefreshToken = generateOpaqueRefreshToken();
  const newTokenHash = hashRefreshToken(newRawRefreshToken);
  const newExpiresAt = new Date(
    Math.min(
      now.getTime() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
      maxFamilyLifetime.getTime(),
    ),
  );

  const newSession = await Session.create({
    userId: user._id,
    familyId: session.familyId,
    parentSessionId: session._id,
    tokenHash: newTokenHash,
    status: 'active',
    familyCreatedAt: session.familyCreatedAt,
    expiresAt: newExpiresAt,
    userAgent: metadata.userAgent || session.userAgent,
    ipAddress: metadata.ipAddress || session.ipAddress,
  });

  // Guard against concurrent family revocation or user suspension/logout-all occurring
  // between the atomic parent update and child session insertion.
  const [parentSessionAfterCreate, userStillValid] = await Promise.all([
    Session.findById(session._id).select('status'),
    User.exists({
      _id: user._id,
      accountStatus: 'active',
      tokenVersion: user.tokenVersion,
    }),
  ]);

  if (parentSessionAfterCreate?.status === 'revoked' || !userStillValid) {
    await Session.updateMany(
      { familyId: session.familyId },
      {
        status: 'revoked',
        revokedAt: new Date(),
        revokedReason: !userStillValid ? 'account_suspended' : 'reuse_detected',
      },
    );

    throw new AppError(
      'Refresh token conflict or revocation detected.',
      401,
      'SESSION_COMPROMISED',
    );
  }

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    sid: newSession._id.toString(),
    tv: user.tokenVersion,
  });

  return {
    user: sanitizeUser(user),
    accessToken,
    rawRefreshToken: newRawRefreshToken,
  };
}

export async function logoutUser(rawRefreshToken?: string): Promise<void> {
  if (rawRefreshToken && rawRefreshToken.trim().length > 0) {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    await Session.findOneAndUpdate(
      { tokenHash, status: 'active' },
      { status: 'revoked', revokedAt: new Date(), revokedReason: 'logout' },
    );
  }
}

export async function logoutAllUserSessions(userId: string): Promise<void> {
  const now = new Date();
  await Session.updateMany(
    { userId, status: 'active' },
    { status: 'revoked', revokedAt: now, revokedReason: 'logout_all' },
  );

  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
}

export async function getAuthenticatedUser(userId: string): Promise<SafeUser> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
}
