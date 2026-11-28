import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { CandidateProfile } from '../models/CandidateProfile';
import { Session } from '../models/Session';
import { User } from '../models/User';

describe('Phases 1–3 — Student Profile, Education & Skills (/api/v1/users/profile)', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await CandidateProfile.deleteMany({});
    await Session.deleteMany({});
    await User.deleteMany({});
  });

  async function registerUser(payload: {
    fullName: string;
    email: string;
    role: 'job_seeker' | 'recruiter';
    companyName?: string;
  }) {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        ...payload,
        password: 'Password123',
      });
    expect(res.status).toBe(201);
    return {
      user: res.body.data.user as { id: string; email: string; role: string },
      accessToken: res.body.data.accessToken as string,
    };
  }

  it('rejects unauthenticated requests (401) and non-candidate roles (403)', async () => {
    const unauthGet = await request(app).get('/api/v1/users/profile/me');
    expect(unauthGet.status).toBe(401);
    expect(unauthGet.body.code).toBe('TOKEN_MISSING');

    const unauthSkill = await request(app)
      .post('/api/v1/users/profile/me/skills')
      .send({ name: 'React' });
    expect(unauthSkill.status).toBe(401);

    const recruiter = await registerUser({
      fullName: 'Sam Recruiter',
      email: 'sam@company.example',
      role: 'recruiter',
      companyName: 'Acme Hiring',
    });

    const recruiterGet = await request(app)
      .get('/api/v1/users/profile/me')
      .set('Authorization', `Bearer ${recruiter.accessToken}`);
    expect(recruiterGet.status).toBe(403);
    expect(recruiterGet.body.code).toBe('FORBIDDEN');

    const recruiterSkill = await request(app)
      .post('/api/v1/users/profile/me/skills')
      .set('Authorization', `Bearer ${recruiter.accessToken}`)
      .send({ name: 'TypeScript', category: 'technical' });
    expect(recruiterSkill.status).toBe(403);
    expect(recruiterSkill.body.code).toBe('FORBIDDEN');
  });

  it('tracks live profile completion across profile basics (70%), education (85%), and skills (100%)', async () => {
    const candidate = await registerUser({
      fullName: 'Kanish Student',
      email: 'student@example.com',
      role: 'job_seeker',
    });

    const initialRes = await request(app)
      .get('/api/v1/users/profile/me')
      .set('Authorization', `Bearer ${candidate.accessToken}`);

    expect(initialRes.status).toBe(200);
    expect(initialRes.body.data.hasProfile).toBe(false);
    expect(initialRes.body.data.profile).toBeNull();
    expect(initialRes.body.data.completion.percentage).toBe(10);

    const createRes = await request(app)
      .put('/api/v1/users/profile/me')
      .set('Authorization', `Bearer ${candidate.accessToken}`)
      .send({
        fullName: 'Kanish Kumar',
        headline: 'Full-Stack Engineering Intern',
        bio: 'Computer science undergraduate building reliable TypeScript and Node.js web applications.',
        phoneNumber: '+91 9876543210',
        profilePhotoUrl: 'https://cdn.example.com/avatar.png',
        location: { city: 'Bengaluru', state: 'Karnataka', country: 'India' },
        socialLinks: {
          linkedin: 'https://linkedin.com/in/kanish',
          github: 'https://github.com/kanish',
          portfolio: 'https://kanish.dev',
        },
        preferredRoles: ['Backend Intern', 'backend intern'],
        preferredEmploymentTypes: ['internship', 'job'],
        preferredLocations: ['Bengaluru', 'Remote'],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.completion.percentage).toBe(70);
    expect(createRes.body.data.completion.missingSections).toEqual([
      'Education',
      'Skills',
    ]);

    const eduRes = await request(app)
      .post('/api/v1/users/profile/me/education')
      .set('Authorization', `Bearer ${candidate.accessToken}`)
      .send({
        institution: 'NIT Karnataka',
        degree: 'B.Tech',
        fieldOfStudy: 'Computer Science',
        startYear: 2022,
        endYear: 2026,
        isCurrent: true,
      });

    expect(eduRes.status).toBe(201);
    expect(eduRes.body.data.completion.percentage).toBe(85);
    expect(eduRes.body.data.completion.missingSections).toEqual(['Skills']);

    const skillRes = await request(app)
      .post('/api/v1/users/profile/me/skills')
      .set('Authorization', `Bearer ${candidate.accessToken}`)
      .send({
        name: 'TypeScript',
        category: 'technical',
      });

    expect(skillRes.status).toBe(201);
    expect(skillRes.body.data.completion.percentage).toBe(100);
    expect(skillRes.body.data.completion.missingSections).toEqual([]);
    expect(skillRes.body.data.profile.skills).toEqual(['typescript']);
  });

  it('supports education add, edit, delete, validation, and cross-user isolation', async () => {
    const candidateA = await registerUser({
      fullName: 'Candidate A',
      email: 'edua@example.com',
      role: 'job_seeker',
    });
    const candidateB = await registerUser({
      fullName: 'Candidate B',
      email: 'edub@example.com',
      role: 'job_seeker',
    });

    const invalidYearRes = await request(app)
      .post('/api/v1/users/profile/me/education')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({
        institution: 'NIT Karnataka',
        degree: 'B.Tech',
        fieldOfStudy: 'Computer Science',
        startYear: 2025,
        endYear: 2022,
      });
    expect(invalidYearRes.status).toBe(400);
    expect(invalidYearRes.body.errors.endYear).toBeDefined();

    const addRes = await request(app)
      .post('/api/v1/users/profile/me/education')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({
        institution: 'NIT Karnataka',
        degree: 'B.Tech',
        fieldOfStudy: 'Computer Science',
        startYear: 2022,
        endYear: 2026,
        isCurrent: true,
        grade: '8.9 CGPA',
      });
    const eduId = addRes.body.data.profile.education[0].id as string;

    const crossEdit = await request(app)
      .patch(`/api/v1/users/profile/me/education/${eduId}`)
      .set('Authorization', `Bearer ${candidateB.accessToken}`)
      .send({
        institution: 'Other',
        degree: 'PhD',
        fieldOfStudy: 'CS',
        startYear: 2020,
      });
    expect(crossEdit.status).toBe(404);

    const editRes = await request(app)
      .patch(`/api/v1/users/profile/me/education/${eduId}`)
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({
        institution: 'NIT Karnataka Surathkal',
        degree: 'B.Tech Honours',
        fieldOfStudy: 'Computer Science & Engineering',
        startYear: 2022,
        endYear: 2026,
        isCurrent: false,
        grade: '9.1 CGPA',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.profile.education[0].institution).toBe(
      'NIT Karnataka Surathkal',
    );

    const deleteRes = await request(app)
      .delete(`/api/v1/users/profile/me/education/${eduId}`)
      .set('Authorization', `Bearer ${candidateA.accessToken}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.profile.education).toHaveLength(0);
  });

  it('supports categorized skills CRUD, duplicate prevention (409), normalized Mongo sync, and cross-user isolation', async () => {
    const candidateA = await registerUser({
      fullName: 'Skills A',
      email: 'skilla@example.com',
      role: 'job_seeker',
    });
    const candidateB = await registerUser({
      fullName: 'Skills B',
      email: 'skillb@example.com',
      role: 'job_seeker',
    });

    const invalidSkill = await request(app)
      .post('/api/v1/users/profile/me/skills')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({ name: '   ', category: 'invalid_category' });
    expect(invalidSkill.status).toBe(400);
    expect(invalidSkill.body.code).toBe('VALIDATION_ERROR');

    const addTs = await request(app)
      .post('/api/v1/users/profile/me/skills')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({ name: 'TypeScript', category: 'technical' });
    expect(addTs.status).toBe(201);
    const tsId = addTs.body.data.profile.skillItems[0].id as string;

    const addDocker = await request(app)
      .post('/api/v1/users/profile/me/skills')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({ name: 'Docker', category: 'tools' });
    expect(addDocker.status).toBe(201);
    expect(addDocker.body.data.profile.skills).toEqual(['typescript', 'docker']);

    // Case-insensitive duplicate rejected with 409
    const dupRes = await request(app)
      .post('/api/v1/users/profile/me/skills')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({ name: 'typescript', category: 'languages' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe('SKILL_ALREADY_EXISTS');

    // Candidate B cannot edit or delete Candidate A's skill
    const crossEdit = await request(app)
      .patch(`/api/v1/users/profile/me/skills/${tsId}`)
      .set('Authorization', `Bearer ${candidateB.accessToken}`)
      .send({ name: 'React', category: 'technical' });
    expect(crossEdit.status).toBe(404);
    expect(crossEdit.body.code).toBe('SKILL_NOT_FOUND');

    const crossDelete = await request(app)
      .delete(`/api/v1/users/profile/me/skills/${tsId}`)
      .set('Authorization', `Bearer ${candidateB.accessToken}`);
    expect(crossDelete.status).toBe(404);

    // Edit TypeScript to Python + Domain/Technical
    const editRes = await request(app)
      .patch(`/api/v1/users/profile/me/skills/${tsId}`)
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({ name: 'Python', category: 'languages' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.profile.skillItems[0].name).toBe('Python');
    expect(editRes.body.data.profile.skillItems[0].category).toBe('languages');
    expect(editRes.body.data.profile.skills).toEqual(['python', 'docker']);

    // Delete skill
    const deleteRes = await request(app)
      .delete(`/api/v1/users/profile/me/skills/${tsId}`)
      .set('Authorization', `Bearer ${candidateA.accessToken}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.profile.skills).toEqual(['docker']);

    const persisted = await CandidateProfile.findOne({ userId: candidateA.user.id });
    expect(persisted!.skills).toEqual(['docker']);
    expect(persisted!.skillItems).toHaveLength(1);
  });

  it('rejects invalid URLs/phone, strips protected fields, and handles DB outage (503)', async () => {
    const candidateA = await registerUser({
      fullName: 'Candidate A',
      email: 'canda@example.com',
      role: 'job_seeker',
    });
    const candidateB = await registerUser({
      fullName: 'Candidate B',
      email: 'candb@example.com',
      role: 'job_seeker',
    });

    const invalidRes = await request(app)
      .put('/api/v1/users/profile/me')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({
        phoneNumber: 'abc',
        bio: 'short',
        socialLinks: { linkedin: 'javascript:alert(1)' },
        profilePhotoUrl: 'ftp://files.example.com/pic.png',
      });
    expect(invalidRes.status).toBe(400);

    const hijackRes = await request(app)
      .put('/api/v1/users/profile/me')
      .set('Authorization', `Bearer ${candidateA.accessToken}`)
      .send({
        userId: candidateB.user.id,
        role: 'admin',
        accountStatus: 'suspended',
        email: 'hijacked@example.com',
        tokenVersion: 99,
        headline: 'Legit Headline Only',
      });
    expect(hijackRes.status).toBe(201);
    expect(hijackRes.body.data.profile.userId).toBe(candidateA.user.id);
    expect(hijackRes.body.data.user.role).toBe('job_seeker');
    expect(await CandidateProfile.findOne({ userId: candidateB.user.id })).toBeNull();

    await disconnectDatabase();
    try {
      const outageRes = await request(app)
        .get('/api/v1/users/profile/me')
        .set('Authorization', `Bearer ${candidateA.accessToken}`);
      expect(outageRes.status).toBe(503);
      expect(outageRes.body.code).toBe('DATABASE_UNAVAILABLE');
    } finally {
      await connectDatabase(mongoServer.getUri());
    }
  });
});
