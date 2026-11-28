import type { DatabaseHealth } from '../config/database';

export interface HealthCheckResponse {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  database: DatabaseHealth;
  timestamp: string;
}

export interface ApiResponse<T = unknown> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  status: 'error';
  message: string;
  code: string;
  errors?: Record<string, string[] | undefined>;
}
