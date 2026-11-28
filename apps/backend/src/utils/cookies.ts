import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';

export const REFRESH_COOKIE_NAME = 'js_refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export function getRefreshTokenCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: REFRESH_COOKIE_PATH,
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  };
}

export function setRefreshTokenCookie(
  res: Response,
  rawRefreshToken: string,
): void {
  res.cookie(
    REFRESH_COOKIE_NAME,
    rawRefreshToken,
    getRefreshTokenCookieOptions(),
  );
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: REFRESH_COOKIE_PATH,
  });
}
