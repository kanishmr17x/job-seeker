import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../models/User';
import { AppError } from '../utils/AppError';

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(
        new AppError(
          'Authentication is required to access this resource.',
          401,
          'UNAUTHORIZED',
        ),
      );
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          'You do not have permission to perform this action.',
          403,
          'FORBIDDEN',
        ),
      );
      return;
    }

    next();
  };
}

export function requireApprovedRecruiter(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    next(
      new AppError(
        'Authentication is required to access this resource.',
        401,
        'UNAUTHORIZED',
      ),
    );
    return;
  }

  if (req.user.role !== 'recruiter') {
    next(
      new AppError(
        'Only recruiters can access this resource.',
        403,
        'FORBIDDEN',
      ),
    );
    return;
  }

  if (req.user.recruiterStatus === 'pending') {
    next(
      new AppError(
        'Your recruiter account is pending admin approval before you can publish opportunities.',
        403,
        'RECRUITER_PENDING',
      ),
    );
    return;
  }

  if (req.user.recruiterStatus === 'rejected') {
    next(
      new AppError(
        'Your recruiter verification was rejected and cannot publish opportunities.',
        403,
        'RECRUITER_REJECTED',
      ),
    );
    return;
  }

  if (req.user.recruiterStatus !== 'approved') {
    next(
      new AppError(
        'Recruiter account must be approved to access this resource.',
        403,
        'RECRUITER_NOT_APPROVED',
      ),
    );
    return;
  }

  next();
}
