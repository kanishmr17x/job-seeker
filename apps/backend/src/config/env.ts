import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load local backend .env first without overriding explicit process env vars.
// Resolves apps/backend/.env independently of process.cwd() for both tsx (src/config/) and compiled dist (dist/config/).
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const DEV_FALLBACK_JWT_SECRET =
  'dev_insecure_jwt_secret_min_32_characters_long_12345';

const INSECURE_SECRET_MARKERS = [
  'insecure',
  'your_32_character',
  'replace_with',
  'changeme',
  'placeholder',
];

function parseBooleanString(fieldName: string) {
  return z
    .union([
      z.boolean(),
      z.string().transform((raw, ctx) => {
        const normalized = raw.trim().toLowerCase();
        if (normalized === '') {
          return undefined;
        }
        if (normalized === 'true') {
          return true;
        }
        if (normalized === 'false') {
          return false;
        }
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${fieldName} must be explicitly "true" or "false".`,
        });
        return z.NEVER;
      }),
    ])
    .optional();
}

function parseDurationToSeconds(raw: string): number | null {
  const match = /^(\d+)(s|m|h|d)?$/i.exec(raw.trim());
  if (!match) {
    return null;
  }
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  const unit = (match[2] ?? 's').toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
  };
  return amount * multipliers[unit];
}

function isWeakOrPlaceholderSecret(secret: string): boolean {
  const lower = secret.toLowerCase();
  if (INSECURE_SECRET_MARKERS.some((marker) => lower.includes(marker))) {
    return true;
  }
  return new Set(secret).size < 8;
}

function normalizeOrigin(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

const rawEnvSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(5000),
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    MONGODB_URI: z.string().trim().optional().default(''),
    JWT_SECRET: z.string().trim().optional(),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
    REFRESH_TOKEN_FAMILY_MAX_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(30),
    REFRESH_TOKEN_PEPPER: z.string().trim().optional().default(''),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(16).default(12),
    FRONTEND_URL: z.string().trim().optional(),
    CORS_ORIGINS: z.string().trim().optional(),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    COOKIE_SECURE: parseBooleanString('COOKIE_SECURE'),
    TRUST_PROXY: parseBooleanString('TRUST_PROXY'),
    AI_SERVICE_URL: z.string().trim().url().default('http://localhost:8000'),
    ADMIN_EMAIL: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === '' ? undefined : v))
      .pipe(z.string().email().optional()),
    ADMIN_PASSWORD: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === '' ? undefined : v)),
    ADMIN_FULL_NAME: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === '' ? undefined : v)),
  })
  .superRefine((data, ctx) => {
    const isProd = data.NODE_ENV === 'production';

    // Validate JWT_SECRET
    if (isProd) {
      if (!data.JWT_SECRET || data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message:
            'JWT_SECRET is required and must be at least 32 characters in production.',
        });
      } else if (isWeakOrPlaceholderSecret(data.JWT_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message:
            'JWT_SECRET must be a strong, non-placeholder secret in production.',
        });
      }
    } else if (data.JWT_SECRET !== undefined && data.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message:
          'JWT_SECRET must be at least 32 characters when explicitly configured.',
      });
    }

    // Validate JWT_ACCESS_EXPIRES_IN (must be valid short-lived duration: 1s to 30m)
    const accessSeconds = parseDurationToSeconds(data.JWT_ACCESS_EXPIRES_IN);
    if (accessSeconds === null || accessSeconds > 1800) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_EXPIRES_IN'],
        message:
          'JWT_ACCESS_EXPIRES_IN must be a valid duration between 1s and 30m (e.g., 15m).',
      });
    }

    // Validate REFRESH_TOKEN_PEPPER
    if (isProd) {
      if (!data.REFRESH_TOKEN_PEPPER || data.REFRESH_TOKEN_PEPPER.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['REFRESH_TOKEN_PEPPER'],
          message:
            'REFRESH_TOKEN_PEPPER is required and must be at least 32 characters in production.',
        });
      } else if (isWeakOrPlaceholderSecret(data.REFRESH_TOKEN_PEPPER)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['REFRESH_TOKEN_PEPPER'],
          message:
            'REFRESH_TOKEN_PEPPER must be a strong, non-placeholder secret in production.',
        });
      }
    } else if (
      data.REFRESH_TOKEN_PEPPER.length > 0 &&
      data.REFRESH_TOKEN_PEPPER.length < 32
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['REFRESH_TOKEN_PEPPER'],
        message:
          'REFRESH_TOKEN_PEPPER must be at least 32 characters when explicitly configured.',
      });
    }

    // Validate SameSite=None requires Secure=true
    const effectiveCookieSecure = data.COOKIE_SECURE ?? isProd;
    if (data.COOKIE_SAME_SITE === 'none' && !effectiveCookieSecure) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is "none".',
      });
    }

    // Validate CORS / FRONTEND_URL origins without leaking default localhost into production
    const explicitFrontendUrl =
      data.FRONTEND_URL && data.FRONTEND_URL.length > 0
        ? data.FRONTEND_URL
        : undefined;
    const explicitCorsOrigins =
      data.CORS_ORIGINS && data.CORS_ORIGINS.length > 0
        ? data.CORS_ORIGINS.split(',')
            .map((s) => s.trim())
            .filter((s) => s.length > 0)
        : [];

    if (isProd && !explicitFrontendUrl && explicitCorsOrigins.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGINS'],
        message:
          'CORS_ORIGINS or FRONTEND_URL must be explicitly configured in production.',
      });
    }

    const candidates = [
      ...explicitCorsOrigins,
      ...(explicitFrontendUrl ? [explicitFrontendUrl] : []),
    ];

    for (const candidate of candidates) {
      if (!normalizeOrigin(candidate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGINS'],
          message: `Invalid HTTP/HTTPS origin in CORS/FRONTEND configuration: ${candidate}`,
        });
      }
    }
  });

export function parseEnv(rawEnv: NodeJS.ProcessEnv) {
  const parsed = rawEnvSchema.parse(rawEnv);
  const isProd = parsed.NODE_ENV === 'production';

  const explicitFrontendUrl =
    parsed.FRONTEND_URL && parsed.FRONTEND_URL.length > 0
      ? normalizeOrigin(parsed.FRONTEND_URL) ?? parsed.FRONTEND_URL
      : undefined;

  const explicitCorsOrigins =
    parsed.CORS_ORIGINS && parsed.CORS_ORIGINS.length > 0
      ? parsed.CORS_ORIGINS.split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0)
          .map((s) => normalizeOrigin(s) ?? s)
      : [];

  let resolvedCorsOrigins: string[];
  if (isProd) {
    resolvedCorsOrigins = Array.from(
      new Set([
        ...explicitCorsOrigins,
        ...(explicitFrontendUrl ? [explicitFrontendUrl] : []),
      ]),
    );
  } else if (explicitCorsOrigins.length > 0 || explicitFrontendUrl) {
    resolvedCorsOrigins = Array.from(
      new Set([
        ...explicitCorsOrigins,
        ...(explicitFrontendUrl ? [explicitFrontendUrl] : []),
      ]),
    );
  } else {
    resolvedCorsOrigins = ['http://localhost:5173'];
  }

  return {
    port: parsed.PORT,
    nodeEnv: parsed.NODE_ENV,
    mongodbUri: parsed.MONGODB_URI,
    jwtSecret: parsed.JWT_SECRET ?? DEV_FALLBACK_JWT_SECRET,
    jwtAccessExpiresIn: parsed.JWT_ACCESS_EXPIRES_IN,
    refreshTokenTtlDays: parsed.REFRESH_TOKEN_TTL_DAYS,
    refreshTokenFamilyMaxDays: parsed.REFRESH_TOKEN_FAMILY_MAX_DAYS,
    refreshTokenPepper: parsed.REFRESH_TOKEN_PEPPER,
    bcryptSaltRounds:
      parsed.NODE_ENV === 'test' ? 4 : parsed.BCRYPT_SALT_ROUNDS,
    frontendUrl:
      explicitFrontendUrl ?? (isProd ? resolvedCorsOrigins[0] : 'http://localhost:5173'),
    corsOrigins: resolvedCorsOrigins,
    cookieSameSite: parsed.COOKIE_SAME_SITE,
    cookieSecure: parsed.COOKIE_SECURE ?? isProd,
    trustProxy: parsed.TRUST_PROXY ?? false,
    aiServiceUrl: parsed.AI_SERVICE_URL,
    adminEmail: parsed.ADMIN_EMAIL,
    adminPassword: parsed.ADMIN_PASSWORD,
    adminFullName: parsed.ADMIN_FULL_NAME,
    apiVersion: 'v1',
  } as const;
}

const initialResult = rawEnvSchema.safeParse(process.env);

if (!initialResult.success) {
  console.error(
    'Invalid backend environment configuration:',
    initialResult.error.flatten().fieldErrors,
  );
  process.exit(1);
}

export const env = parseEnv(process.env);
