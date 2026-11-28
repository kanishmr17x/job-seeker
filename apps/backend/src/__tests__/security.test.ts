import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runSeedAdmin } from '../../scripts/seedAdmin';
import { runSeedDevUsers } from '../../scripts/seedDevUsers';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env, parseEnv } from '../config/env';
import { authenticate } from '../middleware/authenticate';
import { requireApprovedRecruiter, requireRoles } from '../middleware/authorize';
import { verifyCsrfOrigin } from '../middleware/csrfOrigin';
import { errorHandler } from '../middleware/errorHandler';
import {
  createLoginLimiter,
  createRefreshLimiter,
  createRegisterLimiter,
} from '../middleware/rateLimiter';
import { requireDatabase } from '../middleware/requireDatabase';
import { User } from '../models/User';
import { REFRESH_COOKIE_NAME } from '../utils/cookies';
import { signAccessToken } from '../utils/tokens';

describe('Security Middleware, Config, Seed & Resilience', () => {
  let mongoServer: MongoMemoryServer;

  const testApp = express();
  testApp.use(express.json());

  testApp.get(
    '/test/admin-only',
    authenticate,
    requireRoles('admin'),
    (_req, res) => {
      res.json({ success: true, message: 'Admin access granted' });
    },
  );

  testApp.post(
    '/test/publish',
    authenticate,
    requireApprovedRecruiter,
    (_req, res) => {
      res.json({ success: true, message: 'Publishing granted' });
    },
  );

  testApp.get('/test/db-protected', requireDatabase, (_req, res) => {
    res.json({ success: true, message: 'DB access granted' });
  });

  testApp.post('/test/csrf-check', verifyCsrfOrigin, (_req, res) => {
    res.json({ success: true });
  });

  testApp.use(errorHandler);

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    await connectDatabase(uri);
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  describe('Environment validation (parseEnv)', () => {
    const validProdBase: NodeJS.ProcessEnv = {
      NODE_ENV: 'production',
      JWT_SECRET: 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6',
      REFRESH_TOKEN_PEPPER: 'Z9y8X7w6V5u4T3s2R1q0P9o8N7m6L5k4',
      CORS_ORIGINS: 'https://portal.example.com',
    };

    it('explicitly parses "true" and "false" for COOKIE_SECURE and TRUST_PROXY', () => {
      const parsedFalse = parseEnv({
        ...validProdBase,
        COOKIE_SECURE: 'false',
        TRUST_PROXY: 'false',
      });
      expect(parsedFalse.cookieSecure).toBe(false);
      expect(parsedFalse.trustProxy).toBe(false);

      const parsedTrue = parseEnv({
        ...validProdBase,
        COOKIE_SECURE: 'true',
        TRUST_PROXY: 'TRUE',
      });
      expect(parsedTrue.cookieSecure).toBe(true);
      expect(parsedTrue.trustProxy).toBe(true);

      expect(() =>
        parseEnv({
          ...validProdBase,
          COOKIE_SECURE: 'invalid_bool',
        }),
      ).toThrow();
    });

    it('does not include default localhost in production corsOrigins when FRONTEND_URL is omitted', () => {
      const parsed = parseEnv(validProdBase);
      expect(parsed.corsOrigins).toEqual(['https://portal.example.com']);
      expect(parsed.corsOrigins).not.toContain('http://localhost:5173');
    });

    it('enforces strong JWT_SECRET, REFRESH_TOKEN_PEPPER, bounded expiry, and SameSite=None + Secure', () => {
      // Weak/placeholder JWT_SECRET rejected in production
      expect(() =>
        parseEnv({
          ...validProdBase,
          JWT_SECRET: 'dev_insecure_jwt_secret_min_32_characters_long_12345',
        }),
      ).toThrow();

      // Missing REFRESH_TOKEN_PEPPER rejected in production
      expect(() =>
        parseEnv({
          ...validProdBase,
          REFRESH_TOKEN_PEPPER: '',
        }),
      ).toThrow();

      // Long access expiry (> 30m) rejected
      expect(() =>
        parseEnv({
          ...validProdBase,
          JWT_ACCESS_EXPIRES_IN: '2h',
        }),
      ).toThrow();

      // SameSite=None with Secure=false rejected
      expect(() =>
        parseEnv({
          ...validProdBase,
          COOKIE_SAME_SITE: 'none',
          COOKIE_SECURE: 'false',
        }),
      ).toThrow();

      // SameSite=None with Secure=true passes
      const crossSiteProd = parseEnv({
        ...validProdBase,
        COOKIE_SAME_SITE: 'none',
        COOKIE_SECURE: 'true',
      });
      expect(crossSiteProd.cookieSameSite).toBe('none');
      expect(crossSiteProd.cookieSecure).toBe(true);
    });
  });

  describe('Role-based authorization (requireRoles)', () => {
    it('blocks request when calling with unprivileged role (403 FORBIDDEN)', async () => {
      const seeker = await User.create({
        fullName: 'Seeker One',
        email: 'seeker1@example.com',
        passwordHash: 'fakehash',
        role: 'job_seeker',
        accountStatus: 'active',
        tokenVersion: 0,
      });

      const token = signAccessToken({
        sub: seeker._id.toString(),
        role: seeker.role,
        sid: new mongoose.Types.ObjectId().toString(),
        tv: 0,
      });

      const res = await request(testApp)
        .get('/test/admin-only')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('allows access when role matches (200 OK)', async () => {
      const admin = await User.create({
        fullName: 'Admin One',
        email: 'admin1@example.com',
        passwordHash: 'fakehash',
        role: 'admin',
        accountStatus: 'active',
        tokenVersion: 0,
      });

      const token = signAccessToken({
        sub: admin._id.toString(),
        role: admin.role,
        sid: new mongoose.Types.ObjectId().toString(),
        tv: 0,
      });

      const res = await request(testApp)
        .get('/test/admin-only')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('Recruiter approval gate (requireApprovedRecruiter)', () => {
    it('blocks recruiter publishing when status is pending (403 RECRUITER_PENDING)', async () => {
      const pendingRecruiter = await User.create({
        fullName: 'Pending Recruiter',
        email: 'pending@example.com',
        passwordHash: 'fakehash',
        role: 'recruiter',
        accountStatus: 'active',
        recruiterStatus: 'pending',
        recruiterProfile: { companyName: 'Acme' },
        tokenVersion: 0,
      });

      const token = signAccessToken({
        sub: pendingRecruiter._id.toString(),
        role: pendingRecruiter.role,
        sid: new mongoose.Types.ObjectId().toString(),
        tv: 0,
      });

      const res = await request(testApp)
        .post('/test/publish')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('RECRUITER_PENDING');
    });

    it('blocks recruiter publishing when status is rejected (403 RECRUITER_REJECTED)', async () => {
      const rejectedRecruiter = await User.create({
        fullName: 'Rejected Recruiter',
        email: 'rejected@example.com',
        passwordHash: 'fakehash',
        role: 'recruiter',
        accountStatus: 'active',
        recruiterStatus: 'rejected',
        tokenVersion: 0,
      });

      const token = signAccessToken({
        sub: rejectedRecruiter._id.toString(),
        role: rejectedRecruiter.role,
        sid: new mongoose.Types.ObjectId().toString(),
        tv: 0,
      });

      const res = await request(testApp)
        .post('/test/publish')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('RECRUITER_REJECTED');
    });

    it('allows recruiter publishing when status is approved (200 OK)', async () => {
      const approvedRecruiter = await User.create({
        fullName: 'Approved Recruiter',
        email: 'approved@example.com',
        passwordHash: 'fakehash',
        role: 'recruiter',
        accountStatus: 'active',
        recruiterStatus: 'approved',
        tokenVersion: 0,
      });

      const token = signAccessToken({
        sub: approvedRecruiter._id.toString(),
        role: approvedRecruiter.role,
        sid: new mongoose.Types.ObjectId().toString(),
        tv: 0,
      });

      const res = await request(testApp)
        .post('/test/publish')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('CSRF & Origin enforcement (verifyCsrfOrigin)', () => {
    it('rejects requests missing X-Requested-With and application/json header (403 CSRF_HEADER_MISSING)', async () => {
      const res = await request(testApp)
        .post('/test/csrf-check')
        .set('Origin', env.corsOrigins[0]);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('CSRF_HEADER_MISSING');
    });

    it('rejects requests from disallowed Origin or malformed Referer (403 CSRF_ORIGIN_MISMATCH)', async () => {
      const disallowedRes = await request(testApp)
        .post('/test/csrf-check')
        .set('Origin', 'https://evil-attacker.example')
        .set('X-Requested-With', 'XMLHttpRequest');

      expect(disallowedRes.status).toBe(403);
      expect(disallowedRes.body.code).toBe('CSRF_ORIGIN_MISMATCH');

      const malformedRefererRes = await request(testApp)
        .post('/test/csrf-check')
        .set('Referer', 'not-a-valid-url')
        .set('X-Requested-With', 'XMLHttpRequest');

      expect(malformedRefererRes.status).toBe(403);
      expect(malformedRefererRes.body.code).toBe('CSRF_ORIGIN_MISMATCH');
    });

    it('rejects missing Origin/Referer in production mode', async () => {
      const originalNodeEnv = env.nodeEnv;
      (env as { nodeEnv: string }).nodeEnv = 'production';
      try {
        const res = await request(testApp)
          .post('/test/csrf-check')
          .set('X-Requested-With', 'XMLHttpRequest');

        expect(res.status).toBe(403);
        expect(res.body.code).toBe('CSRF_ORIGIN_MISMATCH');
      } finally {
        (env as { nodeEnv: string }).nodeEnv = originalNodeEnv;
      }
    });

    it('allows requests with allowed Origin and X-Requested-With', async () => {
      const res = await request(testApp)
        .post('/test/csrf-check')
        .set('Origin', env.corsOrigins[0])
        .set('X-Requested-With', 'XMLHttpRequest');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('Rate limiting enforcement', () => {
    it('enforces loginLimiter (429 after 5 failed attempts per IP+email)', async () => {
      const limitedApp = express();
      limitedApp.use(express.json());
      limitedApp.post(
        '/login',
        createLoginLimiter({ skipInTest: false, limit: 5 }),
        (_req, res) => {
          res.status(401).json({ success: false });
        },
      );

      for (let i = 0; i < 5; i += 1) {
        const attempt = await request(limitedApp)
          .post('/login')
          .send({ email: 'victim@example.com', password: 'wrong' });
        expect(attempt.status).toBe(401);
      }

      const blocked = await request(limitedApp)
        .post('/login')
        .send({ email: 'victim@example.com', password: 'wrong' });

      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('RATE_LIMIT_EXCEEDED');
    });

    it('enforces registerLimiter and refreshLimiter (429 RATE_LIMIT_EXCEEDED)', async () => {
      const limitedApp = express();
      limitedApp.post(
        '/register',
        createRegisterLimiter({ skipInTest: false, limit: 2 }),
        (_req, res) => res.status(201).json({ success: true }),
      );
      limitedApp.post(
        '/refresh',
        createRefreshLimiter({ skipInTest: false, limit: 2 }),
        (_req, res) => res.status(200).json({ success: true }),
      );

      expect((await request(limitedApp).post('/register')).status).toBe(201);
      expect((await request(limitedApp).post('/register')).status).toBe(201);
      const regBlocked = await request(limitedApp).post('/register');
      expect(regBlocked.status).toBe(429);
      expect(regBlocked.body.code).toBe('RATE_LIMIT_EXCEEDED');

      expect((await request(limitedApp).post('/refresh')).status).toBe(200);
      expect((await request(limitedApp).post('/refresh')).status).toBe(200);
      const refBlocked = await request(limitedApp).post('/refresh');
      expect(refBlocked.status).toBe(429);
      expect(refBlocked.body.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('Admin seed script safety (runSeedAdmin)', () => {
    it('rejects missing, weak, or default placeholder admin credentials', async () => {
      await expect(
        runSeedAdmin({ email: '', password: '', skipConnect: true }),
      ).rejects.toThrow(/ADMIN_EMAIL/);

      await expect(
        runSeedAdmin({
          email: 'admin@custom.example',
          password: 'AdminSecurePassword123',
          skipConnect: true,
        }),
      ).rejects.toThrow(/ADMIN_PASSWORD/);

      await expect(
        runSeedAdmin({
          email: 'admin@custom.example',
          password: 'short',
          skipConnect: true,
        }),
      ).rejects.toThrow(/ADMIN_PASSWORD/);
    });

    it('creates admin once, handles duplicates safely, and rejects colliding non-admin accounts', async () => {
      const first = await runSeedAdmin({
        email: 'rootadmin@custom.example',
        password: 'VeryStrongAdminPass987',
        fullName: 'Root Admin',
        skipConnect: true,
      });
      expect(first.status).toBe('created');

      const duplicate = await runSeedAdmin({
        email: 'rootadmin@custom.example',
        password: 'VeryStrongAdminPass987',
        fullName: 'Root Admin',
        skipConnect: true,
      });
      expect(duplicate.status).toBe('already_exists');

      await User.create({
        fullName: 'Normal Seeker',
        email: 'seekercollision@example.com',
        passwordHash: 'fakehash',
        role: 'job_seeker',
        accountStatus: 'active',
      });

      await expect(
        runSeedAdmin({
          email: 'seekercollision@example.com',
          password: 'VeryStrongAdminPass987',
          skipConnect: true,
        }),
      ).rejects.toThrow(/non-admin/);
    });
  });

  describe('Development multi-role seed safety (runSeedDevUsers)', () => {
    it('refuses to run in production mode', async () => {
      await expect(
        runSeedDevUsers({
          nodeEnv: 'production',
          studentEmail: 'kanish1+student@gmail.com',
          recruiterEmail: 'kanish1+recruiter@gmail.com',
          adminEmail: 'kanish1+admin@gmail.com',
          adminPassword: 'VeryStrongAdminPass987',
          seedPassword: 'DevSeedPassword987',
          skipConnect: true,
        }),
      ).rejects.toThrow(/production/);
    });

    it('rejects duplicate emails across roles and weak passwords', async () => {
      await expect(
        runSeedDevUsers({
          nodeEnv: 'development',
          studentEmail: 'kanish1@gmail.com',
          recruiterEmail: 'kanish1@gmail.com',
          adminEmail: 'kanish1@gmail.com',
          adminPassword: 'VeryStrongAdminPass987',
          seedPassword: 'DevSeedPassword987',
          skipConnect: true,
        }),
      ).rejects.toThrow(/distinct email address/);

      await expect(
        runSeedDevUsers({
          nodeEnv: 'development',
          studentEmail: 'kanish1+student@gmail.com',
          recruiterEmail: 'kanish1+recruiter@gmail.com',
          adminEmail: 'kanish1+admin@gmail.com',
          adminPassword: 'VeryStrongAdminPass987',
          seedPassword: '12345',
          skipConnect: true,
        }),
      ).rejects.toThrow(/DEV_SEED_PASSWORD/);
    });

    it('creates student, approved recruiter, and admin accounts idempotently and supports login', async () => {
      const seedOpts = {
        nodeEnv: 'development',
        studentEmail: 'kanish1+student@gmail.com',
        studentFullName: 'Kanish Student',
        recruiterEmail: 'kanish1+recruiter@gmail.com',
        recruiterFullName: 'Kanish Recruiter',
        recruiterCompanyName: 'Job Seeker Demo Corp',
        recruiterStatus: 'approved' as const,
        adminEmail: 'kanish1+admin@gmail.com',
        adminFullName: 'System Administrator',
        adminPassword: 'VeryStrongAdminPass987',
        seedPassword: 'VeryStrongAdminPass987',
        skipConnect: true,
      };

      const firstRun = await runSeedDevUsers(seedOpts);
      expect(firstRun.accounts).toEqual([
        {
          role: 'job_seeker',
          email: 'kanish1+student@gmail.com',
          status: 'created',
          recruiterStatus: null,
        },
        {
          role: 'recruiter',
          email: 'kanish1+recruiter@gmail.com',
          status: 'created',
          recruiterStatus: 'approved',
        },
        {
          role: 'admin',
          email: 'kanish1+admin@gmail.com',
          status: 'created',
          recruiterStatus: null,
        },
      ]);

      const secondRun = await runSeedDevUsers(seedOpts);
      expect(secondRun.accounts.map((a) => a.status)).toEqual([
        'already_exists',
        'already_exists',
        'already_exists',
      ]);

      const mainApp = createApp();
      for (const expected of [
        { email: 'kanish1+student@gmail.com', role: 'job_seeker' },
        { email: 'kanish1+recruiter@gmail.com', role: 'recruiter' },
        { email: 'kanish1+admin@gmail.com', role: 'admin' },
      ]) {
        const loginRes = await request(mainApp)
          .post('/api/v1/auth/login')
          .send({
            email: expected.email,
            password: 'VeryStrongAdminPass987',
          });
        expect(loginRes.status).toBe(200);
        expect(loginRes.body.data.user.role).toBe(expected.role);
      }
    });
  });

  describe('Database unavailability & reconnection recovery', () => {
    it('returns 503 without clearing refresh cookie, then recovers after reconnection', async () => {
      await disconnectDatabase();

      const mainApp = createApp();

      const loginDown = await request(mainApp)
        .post('/api/v1/auth/login')
        .send({ email: 'test@example.com', password: 'Password123' });

      expect(loginDown.status).toBe(503);
      expect(loginDown.body.code).toBe('DATABASE_UNAVAILABLE');

      // Refresh during DB outage returns 503 and MUST NOT emit Clear-Cookie
      const refreshDown = await request(mainApp)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=existing_cookie_token`]);

      expect(refreshDown.status).toBe(503);
      expect(refreshDown.body.code).toBe('DATABASE_UNAVAILABLE');
      expect(refreshDown.headers['set-cookie']).toBeUndefined();

      const healthDown = await request(mainApp).get('/api/v1/health');
      expect(healthDown.status).toBe(200);
      expect(healthDown.body.database.status).toBe('disconnected');

      // Reconnect and verify recovery
      await connectDatabase(mongoServer.getUri());

      const healthUp = await request(mainApp).get('/api/v1/health');
      expect(healthUp.status).toBe(200);
      expect(healthUp.body.database.status).toBe('connected');

      const loginUp = await request(mainApp)
        .post('/api/v1/auth/login')
        .send({ email: 'missing@example.com', password: 'Password123' });
      expect(loginUp.status).toBe(401);
      expect(loginUp.body.code).toBe('INVALID_CREDENTIALS');
    });
  });
});
