import type { NextFunction, Request, Response } from 'express';
import { isDatabaseConnected } from '../config/database';
import { AppError } from '../utils/AppError';

export function requireDatabase(
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!isDatabaseConnected()) {
    next(
      new AppError(
        'Database service is temporarily unavailable. Please try again shortly.',
        503,
        'DATABASE_UNAVAILABLE',
      ),
    );
    return;
  }
  next();
}
