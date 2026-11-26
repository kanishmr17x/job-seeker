import { Router } from 'express';
import { healthRouter } from './healthRoutes';

const v1Router = Router();

v1Router.use('/health', healthRouter);

export { v1Router };
