# Software Requirements Specification (SRS) — JOB SEEKER

## 1. Project Purpose

**JOB SEEKER** is an Internship and Job Portal designed to connect candidates (students, graduates, and professionals) with recruiters and organizations, augmented by an independent AI microservice for future resume parsing, skill extraction, and role matching.

## 2. Scope & Delivery Strategy

This repository is initialized with a clean, modular foundation before implementing feature modules.

### Phase 1 (Current — Foundation)
- Monorepo structure with separated Frontend, Backend, and AI Service.
- Strict TypeScript configuration across Frontend and Backend.
- Express API foundation with security headers, CORS, centralized error handling, Zod validation middleware, and versioned routing (`/api/v1`).
- Optional MongoDB connection layer that accurately reports unconfigured or disconnected states.
- Independent Python 3.13 FastAPI AI Service with structured logging, Pydantic configuration, and health endpoint.

### Planned Future Phases (Not Yet Implemented)
1. Authentication & Role-Based Access Control (Job Seeker, Recruiter, Admin).
2. Candidate & Recruiter Profiles.
3. Internship and Job Posting Management.
4. Job Search, Filtering, and Application Tracking.
5. AI Resume Analysis and Candidate-Job Matching via `services/ai-service`.
6. Notifications and Admin Moderation Tools.

## 3. Non-Functional Requirements

- **Maintainability:** Clear separation of concerns (`routes` -> `controllers` -> `services` -> `models` in backend; `pages`/`features`/`services` in frontend; `api`/`schemas`/`services` in AI service).
- **Security:** Helmet HTTP headers, strict CORS origin configuration, Zod schema validation at API boundaries, environment-driven secrets excluded from Git.
- **Reliability:** Graceful handling of unconfigured database connections and centralized error responses.
- **Type Safety:** TypeScript `strict: true` in Node/React and Pydantic v2 models in Python.
