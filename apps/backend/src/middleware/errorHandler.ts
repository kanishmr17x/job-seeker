import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';
import type { ApiErrorResponse } from '../types/api';
import { AppError } from '../utils/AppError';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiErrorResponse>,
  _next: NextFunction,
): void {
  // 1. Zod schema validation errors
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      status: 'error',
      message: 'Validation failed',
      code: 'VALIDATION_ERROR',
      errors: err.flatten().fieldErrors,
    });
    return;
  }

  // 2. Controlled operational AppError
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      status: 'error',
      message: err.message,
      code: err.code,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  // 3. MongoDB duplicate key error (code 11000)
  const isMongoDuplicate =
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === 11000;

  if (isMongoDuplicate) {
    const rawKeyPattern = 'keyPattern' in err ? err.keyPattern : null;
    const keyPattern =
      rawKeyPattern && typeof rawKeyPattern === 'object'
        ? (rawKeyPattern as Record<string, unknown>)
        : {};
    const fieldName = Object.keys(keyPattern)[0] || 'field';
    const isEmail = fieldName === 'email';

    res.status(409).json({
      success: false,
      status: 'error',
      message: isEmail
        ? 'An account with this email address already exists.'
        : `A record with this ${fieldName} already exists.`,
      code: isEmail ? 'EMAIL_ALREADY_EXISTS' : 'RESOURCE_ALREADY_EXISTS',
    });
    return;
  }

  // 4. Mongoose CastError (e.g., malformed ObjectId)
  const isCastError =
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name: unknown }).name === 'CastError';

  if (isCastError) {
    res.status(400).json({
      success: false,
      status: 'error',
      message: 'Invalid resource identifier format.',
      code: 'INVALID_ID',
    });
    return;
  }

  // 5. Unhandled unexpected internal server errors
  const message =
    env.nodeEnv === 'production'
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : 'Internal server error';

  if (env.nodeEnv !== 'test') {
    console.error('[error]', err);
  }

  res.status(500).json({
    success: false,
    status: 'error',
    message,
    code: 'INTERNAL_SERVER_ERROR',
  });
}
