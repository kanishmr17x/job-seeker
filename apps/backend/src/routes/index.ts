import { Router } from 'express';
import { authRouter } from './authRoutes';
import { candidateProfileRouter } from './candidateProfileRoutes';
import { healthRouter } from './healthRoutes';

const v1Router = Router();

v1Router.use('/health', healthRouter);
v1Router.use('/auth', authRouter);
v1Router.use('/users/profile', candidateProfileRouter);

export { v1Router };
