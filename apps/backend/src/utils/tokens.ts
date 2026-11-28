import crypto from 'node:crypto';
import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './AppError';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  sid: string;
  tv: number;
}

const JWT_ISSUER = 'job-seeker-api';
const JWT_AUDIENCE = 'job-seeker-client';

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.jwtAccessExpiresIn as SignOptions['expiresIn'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  };

  return jwt.sign(payload, env.jwtSecret, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }) as JwtPayload & AccessTokenPayload;

    if (!decoded.sub || !decoded.role || !decoded.sid || typeof decoded.tv !== 'number') {
      throw new AppError('Malformed authentication token.', 401, 'TOKEN_INVALID');
    }

    return {
      sub: decoded.sub,
      role: decoded.role,
      sid: decoded.sid,
      tv: decoded.tv,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError('Authentication token has expired.', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Authentication token is invalid or malformed.', 401, 'TOKEN_INVALID');
  }
}

export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(rawToken: string): string {
  if (env.refreshTokenPepper && env.refreshTokenPepper.length > 0) {
    return crypto
      .createHmac('sha256', env.refreshTokenPepper)
      .update(rawToken)
      .digest('hex');
  }
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
