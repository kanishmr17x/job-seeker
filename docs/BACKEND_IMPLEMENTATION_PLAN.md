# Backend Implementation Plan — JOB SEEKER

**Document Version:** 1.0.0  
**Phase:** Phase 0 (Requirements & Architecture Review)  
**Target Completion:** Production-Grade Backend Foundation & Full Feature Delivery  
**Approved Baseline Commit:** `8487e5aa6b934c0b2bf6b102c941cd03e98e4f2b`  

---

## Table of Contents

1. [Complete Backend Feature Inventory](#1-complete-backend-feature-inventory)
2. [Requirement-to-API Mapping](#2-requirement-to-api-mapping)
3. [Database Model Plan](#3-database-model-plan)
4. [Endpoint Inventory](#4-endpoint-inventory)
5. [Role and Permission Matrix](#5-role-and-permission-matrix)
6. [Business Rules & State Machines](#6-business-rules--state-machines)
7. [Validation & Error-Handling Strategy](#7-validation--error-handling-strategy)
8. [Security Requirements & Threat Mitigations](#8-security-requirements--threat-mitigations)
9. [Postman API Test Strategy](#9-postman-api-test-strategy)
10. [Frontend Integration Plan](#10-frontend-integration-plan)
11. [Implementation Dependencies & Prerequisites](#11-implementation-dependencies--prerequisites)
12. [Phased Implementation Roadmap & Checklist](#12-phased-implementation-roadmap--checklist)
13. [Review Findings, Ambiguities & Phase 1 Proposal](#13-review-findings-ambiguities--phase-1-proposal)

---

## 1. Complete Backend Feature Inventory

Based on `docs/SRS.md`, `docs/ARCHITECTURE.md`, `docs/AUTHENTICATION_DESIGN.md`, `docs/DATABASE_SCHEMA.md`, and business rules defined for the portal, the backend provides eight core domain modules:

| # | Domain Module | Primary Role(s) | Description |
|---|---|---|---|
| **M1** | **Authentication & Sessions** | All (`guest`, `job_seeker`, `recruiter`, `admin`) | Public registration for candidate & recruiter; timing-safe credential verification; short-lived JWT access tokens; rotating SHA-256 hashed refresh tokens in `HttpOnly` cookies; atomic reuse detection; single-device & all-device logout; token revocation via `tokenVersion`. |
| **M2** | **User & Profile Management** | `job_seeker`, `recruiter`, `admin` | Candidate profile management (headline, bio, skills, education, work experience, resume document reference); recruiter company profile management (company name, industry, size, website, headquarters, logo URL). |
| **M3** | **Recruiter Verification & Administration** | `admin` | Moderation queue for newly registered recruiters (`pending`); admin approve/reject actions with auditable reviewer ID, timestamp, and rejection reasons; account status moderation (`active`, `suspended`, `disabled`); cascade unpublish on recruiter suspension. |
| **M4** | **Opportunity Management (Jobs & Internships)** | `recruiter` (approved), `job_seeker`, `admin` | Full CRUD for job and internship postings; draft vs. published vs. closed vs. archived lifecycle; recruiter ownership boundary enforcement; compensation details (salary range or internship stipend & duration); PPO tracking; automated cascade unpublish on suspension. |
| **M5** | **Opportunity Discovery & Search** | Public (`guest`), `job_seeker` | Unified search, multi-faceted filtering (type, role, remote/hybrid/on-site, salary, stipend, experience level, required skills, location), text search, deterministic sorting, and cursor/page pagination. |
| **M6** | **Application Lifecycle & Tracking** | `job_seeker`, `recruiter` (approved), `admin` | Candidate application submission with resume snapshot; duplicate application prevention; candidate status tracking (`applied`, `reviewing`, `shortlisted`, `interviewed`, `rejected`, `accepted`); recruiter application review pipeline with notes and stage updates. |
| **M7** | **Dashboards & Aggregated Metrics** | `job_seeker`, `recruiter`, `admin` | Candidate metrics (applied, in-review, shortlisted); Recruiter metrics (active postings, applicant volume, pending reviews); Admin platform metrics (total candidates, approved recruiters, pending review backlog, active opportunities, platform applications). |
| **M8** | **AI Microservice Integration** | `job_seeker`, `recruiter`, Backend Service | Backend-to-FastAPI bridge (`services/ai-service` on port 8000) for candidate resume skill extraction, candidate-job match scoring (0–100 match percentage and missing skill analysis). Express orchestrates; FastAPI never accesses MongoDB directly. |

---

## 2. Requirement-to-API Mapping

Each requirement from the SRS and project documentation maps strictly to RESTful endpoints following the `/api/v1` prefix:

```
[Client / Frontend]
        |
        +---> /api/v1/auth/*           -> (M1) Authentication & Sessions
        +---> /api/v1/users/*          -> (M2) Candidate Profile Management
        +---> /api/v1/recruiters/*     -> (M2) Recruiter Profile Management
        +---> /api/v1/admin/*          -> (M3) Recruiter Approval & User Moderation
        +---> /api/v1/opportunities/*  -> (M4, M5) Job & Internship Management & Public Search
        +---> /api/v1/applications/*   -> (M6) Application Submission & Pipeline Review
        +---> /api/v1/dashboard/*      -> (M7) Role-Specific Dashboard Metrics
        +---> /api/v1/ai/*             -> (M8) AI Match Scoring & Resume Skill Extraction
```

---

## 3. Database Model Plan

All persistent data models are managed through Mongoose 8 within `apps/backend/src/models/` with strict TypeScript document definitions, validation hooks, referential integrity guards, and query indexes.

```
+---------------------------------------------------------------------------------------------------+
|                                        MONGODB COLLECTIONS                                        |
+---------------------------------------------------------------------------------------------------+
|                                                                                                   |
|  +--------------------+         1:N         +--------------------+                                |
|  |       users        | ------------------> |      sessions      |                                |
|  +--------------------+                     +--------------------+                                |
|            |                                                                                      |
|            | 1:1                                                                                  |
|            +---------------------------------+                                                    |
|            |                                 |                                                    |
|            v                                 v                                                    |
|  +--------------------+             +--------------------+                                        |
|  | candidate_profiles |             | recruiter_profiles |                                        |
|  +--------------------+             +--------------------+                                        |
|            |                                 |                                                    |
|            |                                 | 1:N                                                |
|            |                                 v                                                    |
|            |                        +--------------------+                                        |
|            |                        |   opportunities    |                                        |
|            |                        +--------------------+                                        |
|            |                                 |                                                    |
|            | 1:N                             | 1:N                                                |
|            v                                 v                                                    |
|  +-------------------------------------------------------+                                        |
|  |                     applications                      |                                        |
|  +-------------------------------------------------------+                                        |
|                                                                                                   |
+---------------------------------------------------------------------------------------------------+
```

### 3.1 `User` Model (`apps/backend/src/models/User.ts`, collection: `users`)
- **Purpose**: Core identity, credentials, roles, account status, and token versioning.
- **Fields**:
  - `_id`: `ObjectId` (Primary Key)
  - `fullName`: `String` (required, trimmed, 2..100 chars)
  - `email`: `String` (required, lowercase, trimmed, unique index)
  - `passwordHash`: `String` (required, `select: false`)
  - `role`: `String` (`enum: ['job_seeker', 'recruiter', 'admin']`, default: `'job_seeker'`)
  - `accountStatus`: `String` (`enum: ['active', 'suspended', 'disabled']`, default: `'active'`, index)
  - `recruiterStatus`: `String | null` (`enum: ['pending', 'approved', 'rejected', null]`, default: `'pending'` for recruiters, `null` for others)
  - `recruiterApproval`: Subdocument:
    - `reviewedBy`: `ObjectId` (`ref: 'User'`, default `null`)
    - `reviewedAt`: `Date | null`
    - `rejectionReason`: `String | null` (max 500 chars)
  - `tokenVersion`: `Number` (required, integer `>= 0`, default `0`)
  - `lastLoginAt`: `Date | null`
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**:
  - `{ email: 1 }` (unique)
  - `{ role: 1, recruiterStatus: 1, createdAt: -1 }` (compound index for admin queue)
  - `{ accountStatus: 1 }`

### 3.2 `Session` Model (`apps/backend/src/models/Session.ts`, collection: `sessions`)
- **Purpose**: Rotating opaque refresh token tracking, family replay detection, session revocation.
- **Fields**:
  - `_id`: `ObjectId` (Primary Key, matched with `sid` claim in JWT)
  - `userId`: `ObjectId` (required, `ref: 'User'`, index)
  - `familyId`: `String` (required, UUID v4 grouping rotated tokens, index)
  - `parentSessionId`: `ObjectId | null` (`ref: 'Session'`)
  - `tokenHash`: `String` (required, 64-char hex HMAC-SHA256 digest, unique index)
  - `status`: `String` (`enum: ['active', 'rotated', 'revoked']`, default: `'active'`, index)
  - `usedAt`: `Date | null`
  - `revokedAt`: `Date | null`
  - `revokedReason`: `String | null` (`enum: ['logout', 'logout_all', 'reuse_detected', 'admin_action', 'account_suspended', 'password_changed', null]`)
  - `userAgent`: `String` (max 512 chars)
  - `ipAddress`: `String` (max 64 chars)
  - `familyCreatedAt`: `Date` (required, origin timestamp of family, caps maximum 30-day family lifetime)
  - `expiresAt`: `Date` (required, index for TTL auto-purge)
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**:
  - `{ tokenHash: 1 }` (unique)
  - `{ userId: 1, status: 1 }` (compound for active session lookups and revocation)
  - `{ familyId: 1 }` (family-wide revocation on reuse)
  - `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL index)

### 3.3 `CandidateProfile` Model (`apps/backend/src/models/CandidateProfile.ts`, collection: `candidate_profiles`)
- **Purpose**: Job seeker portfolio, career details, skills, and resume references.
- **Fields**:
  - `userId`: `ObjectId` (required, unique, `ref: 'User'`)
  - `headline`: `String` (trimmed, max 150 chars)
  - `bio`: `String` (trimmed, max 2000 chars)
  - `phoneNumber`: `String` (trimmed, max 20 chars)
  - `location`: Subdocument `{ city: String, state: String, country: String }`
  - `skills`: `[String]` (trimmed, lowercase, indexed)
  - `experience`: `[{ title: String, company: String, location: String, startDate: Date, endDate: Date, current: Boolean, description: String }]`
  - `education`: `[{ institution: String, degree: String, fieldOfStudy: String, startYear: Number, endYear: Number, grade: String }]`
  - `resume`: Subdocument `{ originalName: String, fileName: String, fileUrl: String, mimeType: String, sizeBytes: Number, uploadedAt: Date }`
  - `socialLinks`: Subdocument `{ github: String, linkedin: String, portfolio: String }`
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**:
  - `{ userId: 1 }` (unique)
  - `{ skills: 1 }`

### 3.4 `RecruiterProfile` Model (`apps/backend/src/models/RecruiterProfile.ts`, collection: `recruiter_profiles`)
- **Purpose**: Company branding, organizational verification details, and hiring authority profile.
- **Fields**:
  - `userId`: `ObjectId` (required, unique, `ref: 'User'`)
  - `companyName`: `String` (required, trimmed, 2..120 chars, index)
  - `companyWebsite`: `String` (trimmed, URL)
  - `companyLogo`: `String` (URL)
  - `industry`: `String` (trimmed, max 100 chars, index)
  - `companySize`: `String` (`enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+']`)
  - `aboutCompany`: `String` (trimmed, max 3000 chars)
  - `headquarters`: Subdocument `{ city: String, state: String, country: String }`
  - `designation`: `String` (trimmed, max 100 chars)
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**:
  - `{ userId: 1 }` (unique)
  - `{ companyName: 1 }`

### 3.5 `Opportunity` Model (`apps/backend/src/models/Opportunity.ts`, collection: `opportunities`)
- **Purpose**: Consolidated management of full-time Jobs and Internships.
- **Fields**:
  - `recruiterId`: `ObjectId` (required, `ref: 'User'`, index)
  - `type`: `String` (`enum: ['job', 'internship']`, required, index)
  - `title`: `String` (required, trimmed, 3..150 chars, index)
  - `description`: `String` (required, trimmed, 20..10000 chars)
  - `category`: `String` (required, trimmed, e.g. `'Engineering'`, `'Product'`, `'Design'`, index)
  - `workplaceType`: `String` (`enum: ['remote', 'hybrid', 'on_site']`, required, index)
  - `location`: Subdocument `{ city: String, state: String, country: String }`
  - `skillsRequired`: `[String]` (required, trimmed, lowercase, index)
  - `experienceLevel`: `String` (`enum: ['entry', 'mid', 'senior', 'lead', null]`, required if `type === 'job'`)
  - `salary`: Subdocument `{ min: Number, max: Number, currency: String, period: String }` (optional for jobs)
  - `internshipDetails`: Subdocument (required if `type === 'internship'`):
    - `durationMonths`: `Number` (required, 1..24)
    - `stipendAmount`: `Number` (required, `>= 0`)
    - `stipendCurrency`: `String` (default `'INR'`)
    - `hasPpo`: `Boolean` (default `false`)
  - `openings`: `Number` (required, integer `>= 1`, default `1`)
  - `status`: `String` (`enum: ['draft', 'published', 'closed', 'archived']`, default `'draft'`, index)
  - `applicationDeadline`: `Date | null` (index)
  - `applicantCount`: `Number` (integer `>= 0`, default `0`)
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**:
  - `{ recruiterId: 1, status: 1 }` (recruiter dashboard management)
  - `{ status: 1, type: 1, createdAt: -1 }` (public catalog pagination)
  - `{ status: 1, workplaceType: 1, category: 1 }` (faceted search filtering)
  - `{ skillsRequired: 1 }` (skill-based candidate matching)
  - Text index: `{ title: 'text', description: 'text', category: 'text' }`

### 3.6 `Application` Model (`apps/backend/src/models/Application.ts`, collection: `applications`)
- **Purpose**: Candidate opportunity submissions, resume snapshots, and recruitment review stages.
- **Fields**:
  - `opportunityId`: `ObjectId` (required, `ref: 'Opportunity'`, index)
  - `candidateId`: `ObjectId` (required, `ref: 'User'`, index)
  - `recruiterId`: `ObjectId` (required, denormalized from Opportunity for O(1) recruiter queries, index)
  - `status`: `String` (`enum: ['applied', 'reviewing', 'shortlisted', 'interviewed', 'rejected', 'accepted']`, default: `'applied'`, index)
  - `resumeSnapshot`: Subdocument (frozen copy of resume at submission time):
    - `fileName`: `String`
    - `fileUrl`: `String`
    - `submittedAt`: `Date`
  - `coverLetter`: `String` (optional, trimmed, max 2000 chars)
  - `matchScore`: `Number | null` (computed by AI Service, 0..100)
  - `recruiterNotes`: `[{ note: String, authorId: ObjectId, createdAt: Date }]`
  - `statusHistory`: `[{ status: String, changedBy: ObjectId, changedAt: Date, reason: String }]`
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**:
  - `{ opportunityId: 1, candidateId: 1 }` (`unique: true`, prevents duplicate submissions)
  - `{ candidateId: 1, createdAt: -1 }` (candidate application history)
  - `{ recruiterId: 1, opportunityId: 1, status: 1 }` (recruiter pipeline filtering)

---

## 4. Endpoint Inventory

All endpoints are mounted on the Express router under `/api/v1`.

### 4.1 System & Health (`/api/v1/health`)
- `GET /api/v1/health` — Public health check reporting service, environment, and live MongoDB state.

### 4.2 Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Public candidate/recruiter registration (returns access token & sets refresh cookie).
- `POST /api/v1/auth/login` — Public login with timing-safe verification and brute-force rate limit.
- `POST /api/v1/auth/refresh` — Single-use rotating refresh token exchange from `HttpOnly` cookie with family reuse detection.
- `POST /api/v1/auth/logout` — Single-device session revocation and cookie clear.
- `POST /api/v1/auth/logout-all` — All-device session revocation, `tokenVersion` increment, and cookie clear.
- `GET /api/v1/auth/me` — Authenticated identity verification returning sanitized User DTO.

### 4.3 Candidate Profile (`/api/v1/users/profile`)
- `GET /api/v1/users/profile/me` — Fetch candidate's own profile (`job_seeker`).
- `PUT /api/v1/users/profile/me` — Create or update candidate profile (`job_seeker`).
- `POST /api/v1/users/profile/resume` — Upload resume document (PDF, max 5MB) (`job_seeker`).
- `GET /api/v1/users/profile/:userId` — View candidate public profile (Authorized `recruiter` or `admin`).

### 4.4 Recruiter Profile & Company (`/api/v1/recruiters`)
- `GET /api/v1/recruiters/profile/me` — Fetch recruiter's company profile & approval status (`recruiter`).
- `PUT /api/v1/recruiters/profile/me` — Update recruiter company details (`recruiter`).
- `GET /api/v1/recruiters/:id` — View public company profile (Public).

### 4.5 Administrative Moderation (`/api/v1/admin`)
- `GET /api/v1/admin/recruiters` — Paginated list of recruiters filtered by `pending`, `approved`, or `rejected`.
- `PATCH /api/v1/admin/recruiters/:userId/approve` — Approve pending recruiter (grants publishing authority).
- `PATCH /api/v1/admin/recruiters/:userId/reject` — Reject recruiter with reason (blocks publishing).
- `GET /api/v1/admin/users` — Paginated user directory with role and status filters.
- `PATCH /api/v1/admin/users/:userId/status` — Modify user status (`active`, `suspended`, `disabled`); revokes sessions and unpublishes opportunities if recruiter.
- `GET /api/v1/admin/metrics` — Platform-wide metrics and pending approval count.

### 4.6 Opportunities — Jobs & Internships (`/api/v1/opportunities`)
- `GET /api/v1/opportunities` — Public search and multi-facet filtering of published opportunities.
- `GET /api/v1/opportunities/:id` — Public detail view of a single opportunity.
- `POST /api/v1/opportunities` — Create new job/internship in `draft` or `published` (`approved` recruiter).
- `GET /api/v1/opportunities/recruiter/my` — List all opportunities owned by the calling recruiter (`recruiter`).
- `PUT /api/v1/opportunities/:id` — Update existing opportunity (`approved` owner recruiter).
- `PATCH /api/v1/opportunities/:id/status` — Transition opportunity status (`published`, `closed`, `archived`) (owner recruiter or admin).
- `DELETE /api/v1/opportunities/:id` — Soft-delete/archive opportunity (owner recruiter or admin).

### 4.7 Applications (`/api/v1/applications`)
- `POST /api/v1/applications` — Submit application with resume snapshot (`job_seeker`).
- `GET /api/v1/applications/my` — List all applications submitted by calling candidate (`job_seeker`).
- `GET /api/v1/applications/opportunity/:opportunityId` — List all applications for an opportunity (owner recruiter).
- `GET /api/v1/applications/:id` — Get application detail (owner candidate, owner recruiter, or admin).
- `PATCH /api/v1/applications/:id/status` — Update application pipeline stage (`reviewing`, `shortlisted`, `rejected`, `accepted`) with audit log (owner recruiter).
- `POST /api/v1/applications/:id/notes` — Add internal recruitment notes (owner recruiter).

### 4.8 Dashboards (`/api/v1/dashboard`)
- `GET /api/v1/dashboard/candidate` — Candidate metrics: applied count, review status distribution.
- `GET /api/v1/dashboard/recruiter` — Recruiter metrics: active postings, total applicants, unreviewed queue.
- `GET /api/v1/dashboard/admin` — System metrics: pending recruiters, total users, opportunities, applications.

### 4.9 AI Integration Bridge (`/api/v1/ai`)
- `POST /api/v1/ai/parse-resume` — Express proxy to FastAPI `/api/v1/resume/parse` for skill & entity extraction.
- `POST /api/v1/ai/match-score` — Compute match percentage between candidate skills/resume and opportunity requirements.

---

## 5. Role and Permission Matrix

| Operation | Guest | `job_seeker` | Recruiter (`pending`) | Recruiter (`approved`) | Recruiter (`rejected`) | `admin` | Suspended / Disabled |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `GET /api/v1/health` | Allow | Allow | Allow | Allow | Allow | Allow | Allow |
| `POST /auth/register` (seeker/recruiter) | Allow | Deny (400) | Deny (400) | Deny (400) | Deny (400) | Deny (400) | Deny (400) |
| `POST /auth/register` (`role: 'admin'`) | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** |
| `POST /auth/login` | Allow | Allow | Allow | Allow | Allow | Allow | **Deny (403)** |
| `POST /auth/refresh` | Cookie | Cookie | Cookie | Cookie | Cookie | Cookie | **Deny (403)** |
| `POST /auth/logout` | Allow | Allow | Allow | Allow | Allow | Allow | Allow |
| `POST /auth/logout-all` | Deny (401) | Allow | Allow | Allow | Allow | Allow | **Deny (403)** |
| `GET /auth/me` | Deny (401) | Allow | Allow | Allow | Allow | Allow | **Deny (403)** |
| Manage candidate profile & resume | Deny (401) | **Allow** | Deny (403) | Deny (403) | Deny (403) | Deny (403) | **Deny (403)** |
| Manage recruiter company profile | Deny (401) | Deny (403) | **Allow** | **Allow** | **Allow** | Deny (403) | **Deny (403)** |
| Search / view published opportunities | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** |
| Create / publish opportunities | Deny (401) | Deny (403) | **Deny (403)** | **Allow** | **Deny (403)** | Deny (403) | **Deny (403)** |
| Manage owned opportunities | Deny (401) | Deny (403) | Deny (403) | **Allow (Own)** | Deny (403) | **Allow (Mod)** | **Deny (403)** |
| Submit application | Deny (401) | **Allow** | Deny (403) | Deny (403) | Deny (403) | Deny (403) | **Deny (403)** |
| View own submitted applications | Deny (401) | **Allow** | Deny (403) | Deny (403) | Deny (403) | Deny (403) | **Deny (403)** |
| Review applicants on owned jobs | Deny (401) | Deny (403) | Deny (403) | **Allow (Own)** | Deny (403) | Deny (403) | **Deny (403)** |
| Admin recruiter approval queue | Deny (401) | Deny (403) | Deny (403) | Deny (403) | Deny (403) | **Allow** | **Deny (403)** |
| Admin approve/reject recruiters | Deny (401) | Deny (403) | Deny (403) | Deny (403) | Deny (403) | **Allow** | **Deny (403)** |
| Admin user account moderation | Deny (401) | Deny (403) | Deny (403) | Deny (403) | Deny (403) | **Allow (≠Self)**| **Deny (403)** |
| Trigger AI match scoring | Deny (401) | Allow | Deny (403) | Allow | Deny (403) | Allow | **Deny (403)** |

---

## 6. Business Rules & State Machines

### 6.1 Recruiter Status State Machine
```
   [Registration]
         |
         v
   +-----------+        Admin Approves       +------------+
   |  pending  | --------------------------> |  approved  | (Can publish opportunities)
   +-----------+                             +------------+
         |                                         |
         | Admin Rejects             Admin Rejects | (Revocation)
         v                                         v
   +-----------+        Admin Approves       +------------+
   |  rejected | --------------------------> | (approved) | (Reinstated; past jobs remain unpub)
   +-----------+                             +------------+
```
- **Rule R1 (Registration Default)**: All recruiters register with `recruiterStatus = 'pending'`.
- **Rule R2 (Publishing Gate)**: Only `recruiterStatus === 'approved'` users with `accountStatus === 'active'` can publish opportunities (`requireApprovedRecruiter` middleware).
- **Rule R3 (Audit Trail)**: When approved or rejected, record `reviewedBy` (admin ID), `reviewedAt`, and `rejectionReason`.
- **Rule R4 (Reinstatement Isolation)**: Reinstating a rejected recruiter does **not** automatically republish previously closed or unpublished opportunities.

### 6.2 Recruiter Suspension & Cascade Unpublish
- **Rule R5 (Cascade Unpublish)**: When an admin suspends or disables a recruiter (`accountStatus = 'suspended' | 'disabled'`) or revokes recruiter status:
  - All `published` opportunities owned by that recruiter are atomically transitioned to `closed` with `closedReason = 'recruiter_suspended'`.
  - Historical records, submitted applications, and candidate histories are strictly preserved.
  - Active sessions are revoked and `tokenVersion` is incremented.
- **Rule R6 (No Auto-Republish)**: If the recruiter is reactivated, opportunities remain `closed` until the recruiter manually reviews and republishes them.

### 6.3 Opportunity Ownership & Integrity
- **Rule R7 (Ownership)**: A recruiter may only edit, close, or view applicants for opportunities where `opportunity.recruiterId.equals(req.user.id)`.
- **Rule R8 (Type Constraints)**:
  - If `type === 'job'`, require valid `experienceLevel` and optional salary range.
  - If `type === 'internship'`, require `internshipDetails.durationMonths` (1..24) and `internshipDetails.stipendAmount` (`>= 0`).
- **Rule R9 (Closed/Archived Immutability)**: Closed or archived opportunities cannot accept new applications.

### 6.4 Application Integrity
- **Rule R10 (Duplicate Prevention)**: A candidate cannot apply to the same opportunity more than once. Enforced via MongoDB unique compound index `{ opportunityId: 1, candidateId: 1 }` and verified in service logic.
- **Rule R11 (Self-Application Disallowed)**: A recruiter cannot apply to their own opportunities.
- **Rule R12 (Resume Snapshot)**: An application must store a frozen snapshot of the candidate's resume at submission time so future candidate profile updates do not alter historical submissions.
- **Rule R13 (Pipeline Transition Rules)**:
  - Allowed status transitions: `applied` -> `reviewing` -> `shortlisted` -> `interviewed` -> (`accepted` | `rejected`).
  - Terminal statuses (`accepted`, `rejected`) can only be modified by explicit recruiter revision with an auditable reason.

### 6.5 Administrative Safeguards
- **Rule R14 (No Self-Modification)**: An admin cannot suspend, disable, or demote their own account (`400 CANNOT_MODIFY_SELF_STATUS`).
- **Rule R15 (No Public Admin Registration)**: `POST /api/v1/auth/register` explicitly forbids `role: 'admin'`. Admin accounts can only be provisioned via the secure offline seed script `npm run seed:admin`.

---

## 7. Validation & Error-Handling Strategy

### 7.1 Input Validation Strategy
Every route uses `validateRequest` with strictly typed Zod schemas (`ZodTypeAny`):
- Bodies, query parameters, and URL path parameters are validated before reaching controller logic.
- Extra unrecognized fields are stripped by default (`strip`).
- Strings are trimmed and sanitized against NoSQL injection operators (`$gt`, `$ne`, `$regex`).
- ObjectIds are validated as 24-character hexadecimal strings (`z.string().regex(/^[0-9a-fA-F]{24}$/)`).

### 7.2 Uniform Response Envelope

#### Standard Success Envelope:
```json
{
  "success": true,
  "message": "Opportunity published successfully",
  "data": {
    "id": "6745a1b2c3d4e5f600000001",
    "title": "Full Stack Engineer"
  }
}
```

#### Standard Error Envelope:
```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": {
    "email": ["Invalid email address format"]
  }
}
```

### 7.3 Centralized Error Handling (`errorHandler.ts` & `AppError.ts`)
- **`AppError(message, statusCode, code, errors)`**: Operational errors carrying deterministic codes (e.g. `INVALID_CREDENTIALS`, `RECRUITER_PENDING`, `DUPLICATE_APPLICATION`, `DATABASE_UNAVAILABLE`).
- **`ZodError`**: Mapped automatically to HTTP 400 with flattened `fieldErrors`.
- **Mongoose `CastError`**: Mapped to HTTP 400 `INVALID_RESOURCE_ID`.
- **MongoDB `11000` Duplicate Key**: Mapped to HTTP 409 `RESOURCE_ALREADY_EXISTS`.
- **Production Safety**: In `NODE_ENV === 'production'`, internal errors (500) hide stack traces and database internal details, returning a clean message `"Internal server error"`.

---

## 8. Security Requirements & Threat Mitigations

| Threat | Impact | Implemented Security Control |
|---|---|---|
| **XSS Token Theft** | Credential theft | JWT access tokens are short-lived (15 min) and kept strictly in frontend JavaScript memory. Refresh tokens reside in `HttpOnly`, `SameSite=Lax` (or `None` for cross-site), `Secure` cookies. |
| **Refresh Token Replay** | Hijacked session | Opaque CSPRNG tokens (48 random bytes). Stored as SHA-256 hashes in MongoDB. Rotated on every single refresh. Reusing a rotated token triggers **family-wide revocation** (`SESSION_COMPROMISED`). |
| **CSRF Attacks on Cookies** | Forced refresh/logout | Strict `verifyCsrfOrigin` middleware checking `Origin`/`Referer` against `CORS_ORIGINS` + requirement of custom `X-Requested-With: XMLHttpRequest` header. |
| **Brute-Force & Credential Stuffing** | Account takeover | `express-rate-limit` on `/auth/login` (5 attempts per 15 min per IP/email) and `/auth/register` (3 per hour per IP). Timing-safe dummy `bcrypt.compare` on non-existent users. |
| **Privilege Escalation** | Admin/Approved spoofing | Server-side role assignment; Zod strips internal flags; `authenticate` loads fresh user status and permissions directly from MongoDB on every request. |
| **Silent Password Truncation** | Password collisions | Zod enforces maximum password length of 72 characters, preventing silent `bcrypt` truncation at 72 bytes. |
| **NoSQL Operator Injection** | Data leak or auth bypass | Strict Zod validation on all inputs; Mongoose schema type coercion; sanitization of user-supplied regex filters. |
| **Database Failure / Outage** | Unhandled crashes or hanging | Graceful startup; `requireDatabase` middleware immediately responds with `503 DATABASE_UNAVAILABLE` without hanging on Mongoose buffering. |

---

## 9. Postman API Test Strategy

A complete Postman workspace will be constructed in `postman/`:
- `postman/Job-Seeker-API.postman_collection.json`
- `postman/Job-Seeker-Local.postman_environment.json`
- `postman/README.md` (Detailed CLI & GUI execution instructions)

### 9.1 Collection Architecture & Variables
- **Environment Variables**:
  - `baseUrl`: `http://localhost:5000/api/v1`
  - `candidateToken`, `recruiterToken`, `adminToken`
  - `candidateId`, `recruiterId`, `adminId`
  - `opportunityId`, `applicationId`
- **Dynamic Variable Capture**:
  - `POST /auth/register` and `POST /auth/login` test scripts automatically extract `data.accessToken` and `data.user.id` into environment variables based on the active test user.

### 9.2 Test Folder Structure
1. **01-System-Health**: Unauthenticated health checks (with & without DB).
2. **02-Authentication**: Register (candidate, recruiter, forbidden admin), Login (success, bad password, suspended), Refresh (rotation, reuse attempt), Logout.
3. **03-User-Profile**: Candidate profile CRUD, resume upload, public profile view.
4. **04-Recruiter-Company**: Recruiter profile CRUD, public company page.
5. **05-Admin-Moderation**: List pending recruiters, approve recruiter, reject recruiter, suspend user.
6. **06-Opportunities**: Create job/internship (pending recruiter blocked, approved recruiter allowed), search & filter, get details, edit, close, unpublish.
7. **07-Applications**: Candidate submit application, duplicate application rejection, recruiter applicant pipeline listing, status stage transition.
8. **08-Dashboards**: Role-specific dashboard metrics.
9. **09-AI-Integration**: Resume parsing & match score endpoints.

### 9.3 Test Assertions in Every Request
- HTTP status code matches expected contract (200, 201, 400, 401, 403, 404, 409, 503).
- JSON schema structure matches envelope (`success`, `message`, `data`).
- Expected error codes returned on negative tests (`VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `RECRUITER_PENDING`, `FORBIDDEN`).

---

## 10. Frontend Integration Plan

Frontend integration occurs in Phase 8 after the backend APIs and test suites are stable:

```
[React App Root]
       |
       v
+------------------+     Axios Interceptors:
|   AuthContext    | --> Request: Attach Bearer <accessToken> from in-memory tokenStore
+------------------+     Response: On 401, trigger single-flight POST /auth/refresh
       |
       +---> [ProtectedRoute] -------> Redirect to /login if unauthenticated
       +---> [RoleRoute] -----------> Enforce job_seeker vs recruiter vs admin
       +---> [ApprovedRecruiterRoute] -> Route to /recruiter/status if pending/rejected
       +---> [Pages / Features] ----> Consumes typed apiClient services (no inline URLs)
```

1. **Centralized Token Store (`apps/frontend/src/services/tokenStore.ts`)**:
   - Holds access token in module-scoped memory closure.
   - Zero tokens stored in `localStorage` or `sessionStorage`.
2. **Axios Client (`apps/frontend/src/services/apiClient.ts`)**:
   - `withCredentials: true` enables browser transmission of `js_refresh_token` cookie.
   - Request interceptor attaches `Authorization: Bearer <token>`.
   - Response interceptor implements **single-flight refresh**: multiple concurrent `401` errors await one shared `refreshPromise`, preventing race conditions and false-positive reuse detection under React 19 `<StrictMode>`.
3. **Authentication Context (`apps/frontend/src/context/AuthContext.tsx`)**:
   - Manages `user`, `isAuthenticated`, `isInitializing`, `login()`, `register()`, `logout()`.
   - On application mount, performs silent background hydration via `POST /api/v1/auth/refresh`.

---

## 11. Implementation Dependencies & Prerequisites

### 11.1 Backend Dependencies Required (`apps/backend`)
To be installed during Phase 1:
```bash
npm install bcrypt jsonwebtoken cookie-parser express-rate-limit --workspace=apps/backend
npm install --save-dev @types/bcrypt @types/jsonwebtoken @types/cookie-parser vitest supertest @types/supertest mongodb-memory-server --workspace=apps/backend
```
- Built-in `node:crypto` is used for CSPRNG token generation and SHA-256 hashing (no extra packages needed).

### 11.2 MongoDB Atlas & Environment Prerequisites
- **Local Development**:
  - `apps/backend/.env` holds `PORT=5000`, `NODE_ENV=development`, `JWT_SECRET` (>= 32 chars), `FRONTEND_URL=http://localhost:5173`, `AI_SERVICE_URL=http://localhost:8000`.
  - When `MONGODB_URI` is provided, connects to MongoDB Atlas or local MongoDB.
  - When `MONGODB_URI` is omitted, server boots gracefully; `requireDatabase` protects stateful endpoints.
- **Automated Testing**:
  - Integration tests run against `mongodb-memory-server` (ephemeral in-memory database).
  - No live Atlas credentials or network access required for CI / test execution.

---

## 12. Phased Implementation Roadmap & Checklist

| Phase | Title | Key Deliverables | Verification Gates |
|---|---|---|---|
| **Phase 0** | **Requirements & Architecture Review** | Complete `docs/BACKEND_IMPLEMENTATION_PLAN.md`, feature matrix, schema blueprints. | Approval from developer/user. |
| **Phase 1** | **Database Foundation & Authentication** | Auth dependencies, `env.ts` update, `requireDatabase`, `User` & `Session` models, JWT & refresh token crypto helpers, CSRF/cookie config, rate limiter, `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/auth/me`, offline `seedAdmin.ts`. | Vitest/Supertest suite for auth; token rotation & reuse detection tests pass. |
| **Phase 2** | **User, Recruiter & Admin Management** | `CandidateProfile` & `RecruiterProfile` models, candidate profile endpoints, recruiter company endpoints, admin recruiter moderation queue (approve/reject with reason), admin user status moderation, cascade unpublish on suspension. | Profile tests pass; RBAC tests verify role boundaries & recruiter approval gate. |
| **Phase 3** | **Opportunity Management** | `Opportunity` model (jobs & internships), CRUD endpoints, recruiter ownership enforcement, status transitions (`draft`, `published`, `closed`), public search & multi-facet filtering with pagination. | Opportunity tests pass; ownership & publishing permissions verified. |
| **Phase 4** | **Applications & Pipeline** | `Application` model, candidate application submission, duplicate prevention, resume snapshot capture, recruiter applicant review pipeline, stage updates (`applied` -> `accepted`/`rejected`), notes. | Application tests pass; duplicate prevention & status transition rules verified. |
| **Phase 5** | **Remaining SRS Features & Dashboards** | Role-specific dashboard metrics (candidate, recruiter, admin), resume upload handler with MIME validation, system notification helpers. | Dashboard metrics tests pass; file upload security verified. |
| **Phase 6** | **AI Service Integration** | Express-to-FastAPI HTTP client, resume parsing proxy, candidate-job match scoring endpoint, error resilience when AI service is offline. | FastAPI pytest passes; Express AI proxy integration tests pass with mock fallback. |
| **Phase 7** | **Complete Postman Test Suite** | Exported Postman collection and environment in `postman/`, Newman/Postman execution guide, automated assertion coverage. | Collection runs cleanly with positive & negative test coverage. |
| **Phase 8** | **Frontend API Integration** | In-memory token store, Axios refresh interceptor, `AuthContext`, route guards (`ProtectedRoute`, `RoleRoute`, `ApprovedRecruiterRoute`), UI pages hooked to real API. | `npm run typecheck`, `npm run lint`, `npm run build`, and browser flow verified. |

---

## 13. Review Findings, Ambiguities & Phase 1 Proposal

### 13.1 Files Inspected During Phase 0
- `docs/SRS.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE_SCHEMA.md`
- `docs/API_DOCUMENTATION.md`
- `docs/DEVELOPMENT_GUIDE.md`
- `docs/AUTHENTICATION_DESIGN.md`
- `apps/backend/src/app.ts`, `server.ts`
- `apps/backend/src/config/database.ts`, `env.ts`
- `apps/backend/src/middleware/errorHandler.ts`, `notFound.ts`, `validateRequest.ts`
- `apps/backend/src/routes/index.ts`, `healthRoutes.ts`
- `apps/backend/src/controllers/healthController.ts`
- `apps/backend/src/services/healthService.ts`
- `apps/backend/src/types/api.ts`
- `apps/backend/src/utils/AppError.ts`, `asyncHandler.ts`
- `apps/backend/package.json`, `tsconfig.json`
- `apps/frontend/package.json`, `src/services/apiClient.ts`, `src/routes/AppRouter.tsx`
- `services/ai-service/main.py`, `app/api/health.py`, `app/core/config.py`
- Root `package.json`, `.env.example`, `.gitignore`, `.vscode/settings.json`

### 13.2 Identified Ambiguities & Recommended Clarifications

1. **API Response Envelope Harmonization**:
   - *Observation*: Initial health check returned `{ "status": "ok", ... }` while Section 8 of the prompt specifies `{ "success": true, "message": "...", "data": {} }` and `{ "success": false, "message": "...", "code": "..." }`.
   - *Resolution*: All domain APIs from Phase 1 onward will use the `{ success, message, data }` and `{ success, message, code, errors }` format as mandated, while `/api/v1/health` maintains its existing status response for backward compatibility.
2. **Opportunity Storage Structure (Jobs vs. Internships)**:
   - *Observation*: Jobs and internships share 90% of attributes (title, description, recruiter, location, skills, category, status, applicants), but internships have stipend and duration while jobs have salary and experience level.
   - *Resolution*: A single polymorphic `opportunities` collection with `type: 'job' | 'internship'` ensures unified search and filtering without redundant collection logic, while Zod strictly validates type-specific fields.
3. **Resume Storage Strategy**:
   - *Observation*: Cloud storage (S3/GCS) requires external cloud credentials not present in `.env.example`.
   - *Resolution*: Implement local disk storage (`apps/backend/uploads/resumes/`) with strict PDF MIME checking and 5MB size limits, abstracted so that transitioning to cloud storage in the future requires modifying only the storage utility.
4. **Testing Database Strategy**:
   - *Observation*: Developer should not have to expose MongoDB Atlas credentials in chat or rely on live network connectivity for tests.
   - *Resolution*: Unit and integration tests in `apps/backend` will use `mongodb-memory-server`, ensuring 100% offline, isolated, reproducible test runs.

### 13.3 Proposed First Implementation Task: Phase 1
Upon approval of this plan, **Phase 1 (Database Foundation and Authentication)** will be executed:
1. Install auth dependencies (`bcrypt`, `jsonwebtoken`, `cookie-parser`, `express-rate-limit`) and testing packages (`vitest`, `supertest`, `mongodb-memory-server`).
2. Extend `env.ts` with JWT secrets, token expiry configurations, cookie settings, and CORS origins.
3. Implement `requireDatabase` middleware to prevent hanging requests when MongoDB is not connected.
4. Implement `User` and `Session` Mongoose models with proper indexes.
5. Implement cryptographic token utilities (JWT HS256 sign/verify, CSPRNG opaque refresh tokens, SHA-256 token hashing).
6. Implement `verifyCsrfOrigin` and cookie configuration middleware.
7. Implement auth validators, services, controllers, and routes (`register`, `login`, `refresh`, `logout`, `logout-all`, `me`).
8. Implement offline admin seed script (`scripts/seedAdmin.ts`).
9. Write unit and integration test suite and verify via `npm run typecheck`, `npm run lint`, and test runner.
