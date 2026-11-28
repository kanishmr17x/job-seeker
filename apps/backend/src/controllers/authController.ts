import type { Request, Response } from 'express';
import {
  getAuthenticatedUser,
  loginUser,
  logoutAllUserSessions,
  logoutUser,
  refreshUserSession,
  registerUser,
} from '../services/authService';
import { AppError } from '../utils/AppError';
import {
  clearRefreshTokenCookie,
  REFRESH_COOKIE_NAME,
  setRefreshTokenCookie,
} from '../utils/cookies';

export async function register(req: Request, res: Response): Promise<void> {
  const result = await registerUser(req.body, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
  });

  setRefreshTokenCookie(res, result.rawRefreshToken);

  res.status(201).json({
    success: true,
    message: 'Registration successful.',
    data: {
      user: result.user,
      accessToken: result.accessToken,
    },
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await loginUser(req.body, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
  });

  setRefreshTokenCookie(res, result.rawRefreshToken);

  res.status(200).json({
    success: true,
    message: 'Login successful.',
    data: {
      user: result.user,
      accessToken: result.accessToken,
    },
  });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  try {
    const result = await refreshUserSession(rawRefreshToken, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    setRefreshTokenCookie(res, result.rawRefreshToken);

    res.status(200).json({
      success: true,
      message: 'Session refreshed successfully.',
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.statusCode === 401 || error.statusCode === 403)
    ) {
      clearRefreshTokenCookie(res);
    }
    throw error;
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  await logoutUser(rawRefreshToken);
  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
    data: null,
  });
}

export async function logoutAll(req: Request, res: Response): Promise<void> {
  await logoutAllUserSessions(req.user!.id);
  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: 'All active sessions have been revoked.',
    data: null,
  });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  const user = await getAuthenticatedUser(req.user!.id);

  res.status(200).json({
    success: true,
    message: 'Authenticated profile retrieved.',
    data: {
      user,
    },
  });
}
