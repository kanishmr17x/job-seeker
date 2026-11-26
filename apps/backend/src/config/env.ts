import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load local backend .env first without overriding explicit process env vars.
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  MONGODB_URI: z.string().trim().optional().default(''),
  JWT_SECRET: z.string().trim().optional().default(''),
  FRONTEND_URL: z.string().trim().url().default('http://localhost:5173'),
  AI_SERVICE_URL: z.string().trim().url().default('http://localhost:8000'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    'Invalid backend environment configuration:',
    parsed.error.flatten().fieldErrors,
  );
  process.exit(1);
}

export const env = {
  port: parsed.data.PORT,
  nodeEnv: parsed.data.NODE_ENV,
  mongodbUri: parsed.data.MONGODB_URI,
  jwtSecret: parsed.data.JWT_SECRET,
  frontendUrl: parsed.data.FRONTEND_URL,
  aiServiceUrl: parsed.data.AI_SERVICE_URL,
  apiVersion: 'v1',
} as const;
