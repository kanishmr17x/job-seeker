import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { Session } from '../models/Session';
import { User } from '../models/User';
import { REFRESH_COOKIE_NAME } from '../utils/cookies';

describe('Authentication & Database Foundation', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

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
    await Session.deleteMany({});
  });

  describe('Database readiness and availability', () => {
    it('returns 200 on health check and reports database connected', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.database.configured).toBe(true);
      expect(res.body.database.status).toBe('connected');
    });
  });

  describe('Registration (POST /api/v1/auth/register)', () => {
    it('registers a job seeker successfully with default active status and no-store headers', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Jane Doe',
          email: 'jane@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      expect(res.status).toBe(201);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers.pragma).toBe('no-cache');
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toBeDefined();
      expect(res.body.data.user.email).toBe('jane@example.com');
      expect(res.body.data.user.role).toBe('job_seeker');
      expect(res.body.data.user.accountStatus).toBe('active');
      expect(res.body.data.user.recruiterStatus).toBeNull();
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.user.passwordHash).toBeUndefined();

      const cookies = res.headers['set-cookie'] as string[] | undefined;
      expect(cookies).toBeDefined();
      expect(
        cookies?.some((c: string) => c.includes(REFRESH_COOKIE_NAME)),
      ).toBe(true);

      const dbUser = await User.findOne({ email: 'jane@example.com' }).select(
        '+passwordHash',
      );
      expect(dbUser).toBeDefined();
      expect(dbUser!.passwordHash).not.toBe('Password123');
      expect(dbUser!.passwordHash.startsWith('$2')).toBe(true);
    });

    it('registers a recruiter with pending approval and company profile', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Alex Smith',
          email: 'alex@acme.example',
          password: 'Password123',
          role: 'recruiter',
          companyName: 'Acme Corporation',
          companyWebsite: 'https://acme.example',
          designation: 'Lead Talent Partner',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe('recruiter');
      expect(res.body.data.user.recruiterStatus).toBe('pending');
      expect(res.body.data.user.recruiterProfile.companyName).toBe(
        'Acme Corporation',
      );
    });

    it('rejects non-HTTP/HTTPS companyWebsite protocols (e.g. javascript:)', async () => {
      const jsRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Alex Smith',
          email: 'xss@acme.example',
          password: 'Password123',
          role: 'recruiter',
          companyName: 'Acme Corporation',
          companyWebsite: 'javascript:alert(1)',
        });

      expect(jsRes.status).toBe(400);
      expect(jsRes.body.code).toBe('VALIDATION_ERROR');
      expect(jsRes.body.errors.companyWebsite).toBeDefined();

      const ftpRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Alex Smith',
          email: 'ftp@acme.example',
          password: 'Password123',
          role: 'recruiter',
          companyName: 'Acme Corporation',
          companyWebsite: 'ftp://acme.example',
        });

      expect(ftpRes.status).toBe(400);
      expect(ftpRes.body.code).toBe('VALIDATION_ERROR');
    });

    it('rejects recruiter registration if companyName is missing', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Alex Smith',
          email: 'alex@acme.example',
          password: 'Password123',
          role: 'recruiter',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors.companyName).toBeDefined();
    });

    it('rejects public registration attempts with role admin', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Hacker Admin',
          email: 'hacker@example.com',
          password: 'Password123',
          role: 'admin',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('rejects registration with duplicate email (409)', async () => {
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'First User',
          email: 'duplicate@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Second User',
          email: 'duplicate@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('EMAIL_ALREADY_EXISTS');
    });

    it('rejects weak or excessively long passwords (> 72 bytes)', async () => {
      const weakRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Weak User',
          email: 'weak@example.com',
          password: 'weak',
          role: 'job_seeker',
        });
      expect(weakRes.status).toBe(400);

      const longRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Long User',
          email: 'long@example.com',
          password: 'A'.repeat(80) + '1a',
          role: 'job_seeker',
        });
      expect(longRes.status).toBe(400);
    });
  });

  describe('Login (POST /api/v1/auth/login)', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Active User',
          email: 'active@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });
    });

    it('logs in successfully with valid credentials and sets no-store headers', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'active@example.com',
          password: 'Password123',
        });

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers.pragma).toBe('no-cache');
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('active@example.com');
      expect(res.body.data.accessToken).toBeDefined();

      const cookies = res.headers['set-cookie'] as string[] | undefined;
      expect(cookies).toBeDefined();
      expect(
        cookies?.some((c: string) => c.includes(REFRESH_COOKIE_NAME)),
      ).toBe(true);
    });

    it('rejects login with invalid password (401)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'active@example.com',
          password: 'WrongPassword123',
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('rejects login with unknown email without leaking existence (401)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'Password123',
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('rejects login for suspended account (403)', async () => {
      await User.updateOne(
        { email: 'active@example.com' },
        { accountStatus: 'suspended' },
      );

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'active@example.com',
          password: 'Password123',
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
    });

    it('rejects login for disabled account (403)', async () => {
      await User.updateOne(
        { email: 'active@example.com' },
        { accountStatus: 'disabled' },
      );

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'active@example.com',
          password: 'Password123',
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('ACCOUNT_DISABLED');
    });
  });

  describe('Current User Profile (GET /api/v1/auth/me)', () => {
    it('returns the authenticated profile with valid Bearer token', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Profile User',
          email: 'profile@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const token = regRes.body.data.accessToken;

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('profile@example.com');
      expect(res.body.data.user.passwordHash).toBeUndefined();
    });

    it('rejects request with missing token (401)', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('TOKEN_MISSING');
    });

    it('rejects request with invalid token (401)', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid.token.payload');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('TOKEN_INVALID');
    });

    it('rejects request with expired access token (401 TOKEN_EXPIRED)', async () => {
      const expiredToken = jwt.sign(
        {
          sub: new mongoose.Types.ObjectId().toString(),
          role: 'job_seeker',
          sid: new mongoose.Types.ObjectId().toString(),
          tv: 0,
        },
        env.jwtSecret,
        {
          algorithm: 'HS256',
          expiresIn: -10,
          issuer: 'job-seeker-api',
          audience: 'job-seeker-client',
        },
      );

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('TOKEN_EXPIRED');
    });

    it('rejects access token if user is suspended or disabled mid-session (403)', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Suspended Mid Session',
          email: 'midsuspend@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const token = regRes.body.data.accessToken;

      await User.updateOne(
        { email: 'midsuspend@example.com' },
        { accountStatus: 'suspended' },
      );

      const suspendedRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(suspendedRes.status).toBe(403);
      expect(suspendedRes.body.code).toBe('ACCOUNT_SUSPENDED');

      await User.updateOne(
        { email: 'midsuspend@example.com' },
        { accountStatus: 'disabled' },
      );

      const disabledRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(disabledRes.status).toBe(403);
      expect(disabledRes.body.code).toBe('ACCOUNT_DISABLED');
    });
  });

  describe('Refresh & Rotation (POST /api/v1/auth/refresh)', () => {
    it('rotates refresh token and returns new access token', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Refresh User',
          email: 'refresh@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const cookieHeader = regRes.headers['set-cookie'];
      expect(cookieHeader).toBeDefined();
      const refreshCookie = cookieHeader[0];

      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [refreshCookie]);

      expect(refreshRes.status).toBe(200);
      expect(refreshRes.headers['cache-control']).toBe('no-store');
      expect(refreshRes.body.success).toBe(true);
      expect(refreshRes.body.data.accessToken).toBeDefined();

      const newCookies = refreshRes.headers['set-cookie'];
      expect(newCookies).toBeDefined();

      const sessions = await Session.find({});
      expect(sessions.length).toBe(2);
      expect(sessions.some((s) => s.status === 'rotated')).toBe(true);
      expect(sessions.some((s) => s.status === 'active')).toBe(true);
    });

    it('detects refresh token reuse and revokes entire family (401 SESSION_COMPROMISED)', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Reuse User',
          email: 'reuse@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const initialCookie = regRes.headers['set-cookie'][0];

      const firstRefresh = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [initialCookie]);
      expect(firstRefresh.status).toBe(200);

      const replayRes = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [initialCookie]);

      expect(replayRes.status).toBe(401);
      expect(replayRes.body.code).toBe('SESSION_COMPROMISED');

      const activeSessions = await Session.find({ status: 'active' });
      expect(activeSessions.length).toBe(0);

      const revokedSessions = await Session.find({ status: 'revoked' });
      expect(revokedSessions.length).toBeGreaterThan(0);
    });

    it('leaves zero active child sessions when concurrent refresh requests race', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Concurrent User',
          email: 'concurrent@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const initialCookie = regRes.headers['set-cookie'][0];

      const [resA, resB] = await Promise.all([
        request(app)
          .post('/api/v1/auth/refresh')
          .set('X-Requested-With', 'XMLHttpRequest')
          .set('Cookie', [initialCookie]),
        request(app)
          .post('/api/v1/auth/refresh')
          .set('X-Requested-With', 'XMLHttpRequest')
          .set('Cookie', [initialCookie]),
      ]);

      const statuses = [resA.status, resB.status].sort();
      // Either one won and one saw conflict (200 & 401), or both rejected (401 & 401)
      expect(
        (statuses[0] === 200 && statuses[1] === 401) ||
          (statuses[0] === 401 && statuses[1] === 401),
      ).toBe(true);

      // Verify NO active session remains in the compromised family
      const activeSessions = await Session.find({ status: 'active' });
      expect(activeSessions.length).toBe(0);
    });

    it('rejects refresh with missing cookie (401 REFRESH_TOKEN_MISSING)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest');

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('REFRESH_TOKEN_MISSING');
    });

    it('rejects refresh with unknown/invalid cookie (401 INVALID_REFRESH_TOKEN)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [`${REFRESH_COOKIE_NAME}=invalid_unknown_token_value`]);

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('rejects expired refresh token and records revokedReason=expired', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Expired Session User',
          email: 'expiredrefresh@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const initialCookie = regRes.headers['set-cookie'][0];

      await Session.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });

      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [initialCookie]);

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('REFRESH_TOKEN_EXPIRED');

      const session = await Session.findOne({});
      expect(session!.status).toBe('revoked');
      expect(session!.revokedReason).toBe('expired');
    });

    it('rejects refresh when 30-day family max lifetime is exceeded', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Family Cap User',
          email: 'familycap@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const initialCookie = regRes.headers['set-cookie'][0];

      await Session.updateMany(
        {},
        { familyCreatedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
      );

      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [initialCookie]);

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('REFRESH_TOKEN_EXPIRED');
    });

    it('rejects refresh after account suspension or disabling and revokes sessions', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Suspended Refresh User',
          email: 'suspendedrefresh@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const cookie = regRes.headers['set-cookie'][0];

      await User.updateOne(
        { email: 'suspendedrefresh@example.com' },
        { accountStatus: 'suspended' },
      );

      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [cookie]);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('ACCOUNT_SUSPENDED');

      const activeSessions = await Session.find({ status: 'active' });
      expect(activeSessions.length).toBe(0);
    });
  });

  describe('Logout & Logout-All', () => {
    it('logs out and revokes current session', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Logout User',
          email: 'logout@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const cookie = regRes.headers['set-cookie'][0];

      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', [cookie]);

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      const session = await Session.findOne({});
      expect(session!.status).toBe('revoked');
      expect(session!.revokedReason).toBe('logout');
    });

    it('logs out all devices and invalidates active access tokens by incrementing tokenVersion', async () => {
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Logout All User',
          email: 'logoutall@example.com',
          password: 'Password123',
          role: 'job_seeker',
        });

      const token = regRes.body.data.accessToken;

      const logoutAllRes = await request(app)
        .post('/api/v1/auth/logout-all')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Authorization', `Bearer ${token}`);

      expect(logoutAllRes.status).toBe(200);
      expect(logoutAllRes.body.success).toBe(true);

      const dbUser = await User.findOne({ email: 'logoutall@example.com' });
      expect(dbUser!.tokenVersion).toBe(1);

      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(meRes.status).toBe(401);
      expect(meRes.body.code).toBe('TOKEN_REVOKED');
    });
  });
});
