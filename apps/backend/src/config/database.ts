import mongoose from 'mongoose';
import { env } from './env';

export type DatabaseConnectionStatus =
  | 'not_configured'
  | 'connected'
  | 'connecting'
  | 'disconnected'
  | 'disconnecting'
  | 'error';

export interface DatabaseHealth {
  configured: boolean;
  status: DatabaseConnectionStatus;
}

let connectionError = false;

const READY_STATE_MAP: Record<number, DatabaseConnectionStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function isDatabaseConfigured(): boolean {
  return env.mongodbUri.length > 0;
}

export function getDatabaseHealth(): DatabaseHealth {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      status: 'not_configured',
    };
  }

  if (connectionError && mongoose.connection.readyState === 0) {
    return {
      configured: true,
      status: 'error',
    };
  }

  return {
    configured: true,
    status: READY_STATE_MAP[mongoose.connection.readyState] ?? 'disconnected',
  };
}

export async function connectDatabase(): Promise<void> {
  if (!isDatabaseConfigured()) {
    console.warn(
      '[database] MONGODB_URI is not configured. Running without a database connection.',
    );
    return;
  }

  try {
    connectionError = false;
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.info('[database] Connected to MongoDB.');
  } catch (error) {
    connectionError = true;
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[database] Failed to connect to MongoDB: ${message}`);
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.info('[database] Disconnected from MongoDB.');
  }
}
