import type { Request, Response } from 'express';
import { getHealthStatus } from '../services/healthService';

export function healthCheck(_req: Request, res: Response): void {
  res.status(200).json(getHealthStatus());
}
