import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env';

const PUBLIC_DNS_FALLBACK_SERVERS = ['8.8.8.8', '1.1.1.1'];

function sanitizeMongoMessage(message: string): string {
  return message.replace(
    /(mongodb(?:\+srv)?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi,
    '$1***:***@',
  );
}

function isSrvDnsRefusedError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('querySrv ECONNREFUSED');
}

async function connectWithSrvDnsFallback(uri: string): Promise<void> {
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
  } catch (error) {
    if (!uri.startsWith('mongodb+srv://') || !isSrvDnsRefusedError(error)) {
      throw error;
    }

    const currentServers = dns.getServers();
    const alreadyUsingFallback = PUBLIC_DNS_FALLBACK_SERVERS.every((server) =>
      currentServers.includes(server),
    );
    if (alreadyUsingFallback) {
      throw error;
    }

    if (env.nodeEnv !== 'test') {
      console.warn(
        '[database] Local DNS refused MongoDB SRV lookup. Retrying with public DNS fallback (8.8.8.8, 1.1.1.1).',
      );
    }

    dns.setServers(PUBLIC_DNS_FALLBACK_SERVERS);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
  }
}

// Disable Mongoose command buffering so operations fail fast when the database is unavailable
// instead of causing incoming requests to hang until timeout.
mongoose.set('bufferCommands', false);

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
let configuredUri = env.mongodbUri;

const READY_STATE_MAP: Record<number, DatabaseConnectionStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

mongoose.connection.on('connected', () => {
  connectionError = false;
  if (env.nodeEnv !== 'test') {
    console.info('[database] MongoDB connection established.');
  }
});

mongoose.connection.on('error', (err) => {
  connectionError = true;
  if (env.nodeEnv !== 'test') {
    console.error(
      '[database] MongoDB connection error:',
      err instanceof Error ? err.message : err,
    );
  }
});

mongoose.connection.on('disconnected', () => {
  if (env.nodeEnv !== 'test') {
    console.warn('[database] MongoDB disconnected.');
  }
});

export function isDatabaseConfigured(): boolean {
  return (configuredUri && configuredUri.length > 0) || mongoose.connection.readyState !== 0;
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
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

export async function connectDatabase(customUri?: string): Promise<void> {
  const uri = customUri || env.mongodbUri;

  if (!uri || uri.length === 0) {
    if (env.nodeEnv !== 'test') {
      console.warn(
        '[database] MONGODB_URI is not configured. Running without a database connection.',
      );
    }
    return;
  }

  configuredUri = uri;

  try {
    connectionError = false;
    await connectWithSrvDnsFallback(uri);
    connectionError = false;
    if (env.nodeEnv !== 'test') {
      console.info('[database] Connected to MongoDB.');
    }
  } catch (error) {
    connectionError = true;
    const rawMessage = error instanceof Error ? error.message : 'Unknown error';
    const message = sanitizeMongoMessage(rawMessage);
    if (env.nodeEnv !== 'test') {
      console.error(`[database] Failed to connect to MongoDB: ${message}`);
    }
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    if (env.nodeEnv !== 'test') {
      console.info('[database] Disconnected from MongoDB.');
    }
  }
}
