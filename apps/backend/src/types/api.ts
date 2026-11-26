import type { DatabaseHealth } from '../config/database';

export interface HealthCheckResponse {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  database: DatabaseHealth;
  timestamp: string;
}

export interface ApiErrorResponse {
  status: 'error';
  message: string;
  errors?: Record<string, string[] | undefined>;
}
