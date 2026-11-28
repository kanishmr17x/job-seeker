import rateLimit, { ipKeyGenerator, type Options } from 'express-rate-limit';
import { env } from '../config/env';

interface LimiterOverrides {
  skipInTest?: boolean;
  limit?: number;
  windowMs?: number;
}

export function createRegisterLimiter(overrides: LimiterOverrides = {}) {
  const skipInTest = overrides.skipInTest ?? true;

  return rateLimit({
    windowMs: overrides.windowMs ?? 60 * 60 * 1000,
    limit: overrides.limit ?? 5,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => skipInTest && env.nodeEnv === 'test',
    message: {
      success: false,
      status: 'error',
      message: 'Too many registration attempts. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
    },
  });
}

export function createLoginLimiter(overrides: LimiterOverrides = {}) {
  const skipInTest = overrides.skipInTest ?? true;

  const keyGenerator: Options['keyGenerator'] = (req) => {
    const ip = ipKeyGenerator(req.ip || '127.0.0.1');
    const rawEmail = (req.body as { email?: unknown } | undefined)?.email;
    const email =
      typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    return email ? `${ip}:${email}` : ip;
  };

  return rateLimit({
    windowMs: overrides.windowMs ?? 15 * 60 * 1000,
    limit: overrides.limit ?? 5,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator,
    skip: () => skipInTest && env.nodeEnv === 'test',
    message: {
      success: false,
      status: 'error',
      message: 'Too many failed login attempts. Please try again after 15 minutes.',
      code: 'RATE_LIMIT_EXCEEDED',
    },
  });
}

export function createRefreshLimiter(overrides: LimiterOverrides = {}) {
  const skipInTest = overrides.skipInTest ?? true;

  return rateLimit({
    windowMs: overrides.windowMs ?? 15 * 60 * 1000,
    limit: overrides.limit ?? 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => skipInTest && env.nodeEnv === 'test',
    message: {
      success: false,
      status: 'error',
      message: 'Too many token refresh requests. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
    },
  });
}

export const registerLimiter = createRegisterLimiter();
export const loginLimiter = createLoginLimiter();
export const refreshLimiter = createRefreshLimiter();
