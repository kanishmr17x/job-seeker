import type { NextFunction, Request, Response } from 'express';
import { User, type RecruiterStatus, type UserAccountStatus, type UserRole } from '../models/User';
import { AppError } from '../utils/AppError';
import { verifyAccessToken } from '../utils/tokens';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  accountStatus: UserAccountStatus;
  recruiterStatus: RecruiterStatus | null;
  tokenVersion: number;
}

export interface AuthContext {
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      auth?: AuthContext;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(
        'Authentication token required.',
        401,
        'TOKEN_MISSING',
      );
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      throw new AppError(
        'Authentication token required.',
        401,
        'TOKEN_MISSING',
      );
    }

    const payload = verifyAccessToken(token);

    const user = await User.findById(payload.sub).select(
      '+accountStatus +tokenVersion +recruiterStatus +email',
    );

    if (!user) {
      throw new AppError(
        'Account associated with token no longer exists.',
        401,
        'USER_NOT_FOUND',
      );
    }

    if (user.tokenVersion !== payload.tv) {
      throw new AppError(
        'Authentication token has been revoked.',
        401,
        'TOKEN_REVOKED',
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

    req.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      recruiterStatus: user.recruiterStatus,
      tokenVersion: user.tokenVersion,
    };

    req.auth = {
      sessionId: payload.sid,
    };

    next();
  } catch (error) {
    next(error);
  }
}
