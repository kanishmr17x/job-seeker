import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

function extractRequestOrigin(req: Request): {
  origin: string | null;
  malformed: boolean;
} {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.trim().length > 0) {
    try {
      return { origin: new URL(originHeader.trim()).origin, malformed: false };
    } catch {
      return { origin: null, malformed: true };
    }
  }

  const refererHeader = req.headers.referer;
  if (typeof refererHeader === 'string' && refererHeader.trim().length > 0) {
    try {
      return { origin: new URL(refererHeader.trim()).origin, malformed: false };
    } catch {
      return { origin: null, malformed: true };
    }
  }

  return { origin: null, malformed: false };
}

function hasApprovedCsrfHeader(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (
    typeof xRequestedWith === 'string' &&
    xRequestedWith.trim().toLowerCase() === 'xmlhttprequest'
  ) {
    return true;
  }

  const contentType = req.headers['content-type'];
  if (
    typeof contentType === 'string' &&
    contentType.toLowerCase().includes('application/json')
  ) {
    return true;
  }

  return false;
}

export function verifyCsrfOrigin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const { origin, malformed } = extractRequestOrigin(req);

  if (malformed) {
    next(
      new AppError(
        'Cross-site request blocked: Malformed Origin or Referer header.',
        403,
        'CSRF_ORIGIN_MISMATCH',
      ),
    );
    return;
  }

  if (env.nodeEnv === 'production') {
    if (!origin || !env.corsOrigins.includes(origin)) {
      next(
        new AppError(
          'Cross-site request blocked: Missing or disallowed Origin.',
          403,
          'CSRF_ORIGIN_MISMATCH',
        ),
      );
      return;
    }
  } else if (origin && !env.corsOrigins.includes(origin)) {
    next(
      new AppError(
        'Cross-site request blocked: Origin does not match allowed domains.',
        403,
        'CSRF_ORIGIN_MISMATCH',
      ),
    );
    return;
  }

  if (!hasApprovedCsrfHeader(req)) {
    next(
      new AppError(
        'Cross-site request blocked: Required CSRF header is missing.',
        403,
        'CSRF_HEADER_MISSING',
      ),
    );
    return;
  }

  next();
}
