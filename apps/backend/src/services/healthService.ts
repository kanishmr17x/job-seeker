import { getDatabaseHealth } from '../config/database';
import { env } from '../config/env';
import type { HealthCheckResponse } from '../types/api';

export function getHealthStatus(): HealthCheckResponse {
  return {
    status: 'ok',
    service: 'job-seeker-backend',
    version: env.apiVersion,
    environment: env.nodeEnv,
    database: getDatabaseHealth(),
    timestamp: new Date().toISOString(),
  };
}
