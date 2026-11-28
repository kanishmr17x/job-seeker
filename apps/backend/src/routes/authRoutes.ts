import { Router } from 'express';
import {
  getMe,
  login,
  logout,
  logoutAll,
  refresh,
  register,
} from '../controllers/authController';
import { authenticate } from '../middleware/authenticate';
import { verifyCsrfOrigin } from '../middleware/csrfOrigin';
import {
  loginLimiter,
  refreshLimiter,
  registerLimiter,
} from '../middleware/rateLimiter';
import { requireDatabase } from '../middleware/requireDatabase';
import { validateRequest } from '../middleware/validateRequest';
import { asyncHandler } from '../utils/asyncHandler';
import { loginSchema, registerSchema } from '../validators/authValidators';

const authRouter = Router();

authRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  next();
});

authRouter.use(requireDatabase);

authRouter.post(
  '/register',
  registerLimiter,
  validateRequest({ body: registerSchema }),
  asyncHandler(register),
);

authRouter.post(
  '/login',
  loginLimiter,
  validateRequest({ body: loginSchema }),
  asyncHandler(login),
);

authRouter.post(
  '/refresh',
  refreshLimiter,
  verifyCsrfOrigin,
  asyncHandler(refresh),
);

authRouter.post('/logout', verifyCsrfOrigin, asyncHandler(logout));

authRouter.post(
  '/logout-all',
  authenticate,
  verifyCsrfOrigin,
  asyncHandler(logoutAll),
);

authRouter.get('/me', authenticate, asyncHandler(getMe));

export { authRouter };
