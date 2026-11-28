# Authentication & Authorization Architecture — JOB SEEKER

> **Stage:** Stage 2 — Design & Specification  
> **Status:** Proposed Design (No Application Code Implemented)  
> **Baseline Commit:** `8487e5aa6b934c0b2bf6b102c941cd03e98e4f2b` (`main`)

---

## 1. Architecture Overview

This document defines the authentication, session management, Role-Based Access Control (RBAC), and recruiter approval architecture for the **JOB SEEKER** monorepo (`apps/frontend`, `apps/backend`, and `services/ai-service`).

### 1.1 High-Level Security Topology

```text
+----------------------------------+         HTTPS / HTTP (dev)         +----------------------------------+
|   Frontend SPA (apps/frontend)   | ---------------------------------> |   Backend API (apps/backend)     |
|   React 19 + Vite + Axios        |  Authorization: Bearer <accessJWT> |   Express + TypeScript + Zod     |
|                                  |  Cookie: js_refresh_token          |                                  |
|  - Access Token: React/JS Memory |  (HttpOnly, scoped /api/v1/auth)   |  - Issues/Verifies JWTs (HS256)  |
|  - No tokens in localStorage     |                                    |  - Rotates opaque refresh tokens |
|  - Single-flight 401 refresh     | <--------------------------------- |  - Enforces RBAC & approval      |
+----------------------------------+   JSON + Set-Cookie (HttpOnly)     +----------------+-----------------+
                                                                                         |
                                                +----------------------------------------+----------------------------------------+
                                                | Mongoose ODM                                                                    | Internal HTTP (future)
                                                v                                                                                 v
                                    +------------------------+                                                        +------------------------+
                                    |     MongoDB Atlas      |                                                        |  AI Service (FastAPI)  |
                                    | - users                |                                                        |  services/ai-service   |
                                    | - sessions (TTL)       |                                                        |  (No direct user auth) |
                                    +------------------------+                                                        +------------------------+
```

### 1.2 Existing Reusable Foundation Components

Inspection of the current repository confirms the following reusable building blocks already exist:

| Layer | File | Reusable Component / Behavior | How Stage 3 Will Reuse It |
| --- | --- | --- | --- |
| Backend App | `apps/backend/src/app.ts` | `createApp()`, `helmet()`, `cors({ origin: env.frontendUrl, credentials: true })`, `express.json({ limit: '1mb' })` | Retain `helmet()` and JSON parser; expand `cors()` origin check to allowlist; register `cookieParser()` and auth/admin routers on `v1Router`. |
| Backend Env | `apps/backend/src/config/env.ts` | Zod-validated `envSchema` loading `apps/backend/.env` | Extend schema with JWT access expiry, refresh TTL, cookie flags, bcrypt rounds, and CORS origins. |
| Backend DB | `apps/backend/src/config/database.ts` | `connectDatabase()`, `isDatabaseConfigured()`, `getDatabaseHealth()` | Keep graceful startup for `/api/v1/health`; guard DB-dependent auth/admin routes when DB is disconnected. |
| Backend Validation | `apps/backend/src/middleware/validateRequest.ts` | `validateRequest({ body, query, params })` | Reuse directly on all `/auth/*` and `/admin/*` endpoints for Zod validation. |
| Backend Errors | `apps/backend/src/utils/AppError.ts`, `apps/backend/src/middleware/errorHandler.ts` | `AppError` + centralized `errorHandler` handling `ZodError`, `AppError`, and `500` | Reuse for all `400`/`401`/`403`/`409`/`429`/`503` responses with minimal extension for machine-readable error codes. |
| Backend Async | `apps/backend/src/utils/asyncHandler.ts` | `asyncHandler()` wrapper | Wrap all async auth/admin controllers so rejections route to `errorHandler`. |
| Backend Routing | `apps/backend/src/routes/index.ts` | `v1Router` mounted at `/api/v1` | Mount `/auth` and `/admin` routers cleanly alongside `/health`. |
| Backend Placeholders | `apps/backend/src/models/.gitkeep`, `apps/backend/src/validators/.gitkeep` | Dedicated directories for Mongoose models and Zod schemas | Place `User.ts`, `Session.ts`, `authValidators.ts`, `adminValidators.ts` here. |
| Frontend HTTP | `apps/frontend/src/services/apiClient.ts` | Centralized Axios instance (`baseURL: env.apiBaseUrl`) | Add `withCredentials: true`, Bearer token request interceptor, and single-flight 401 refresh response interceptor. |
| Frontend Routing | `apps/frontend/src/routes/AppRouter.tsx`, `apps/frontend/src/layouts/MainLayout.tsx` | `BrowserRouter` + `Routes` + layout `<Outlet />` | Add `ProtectedRoute`, `RoleRoute`, `ApprovedRecruiterRoute`, and `PublicOnlyRoute` wrappers. |
| Frontend Placeholders | `apps/frontend/src/context/.gitkeep`, `apps/frontend/src/hooks/.gitkeep`, `apps/frontend/src/features/.gitkeep`, `apps/frontend/src/components/.gitkeep` | Feature-oriented directory structure | Place `AuthContext.tsx`, `useAuth.ts`, `features/auth/*`, and route guard components here. |

### 1.3 Architectural Conflicts & Minimal Resolutions

Reviewing the current codebase against the required security architecture reveals seven concrete conflicts or gaps. Each has a minimal resolution that preserves the existing Stage 1 structure:

1. **Missing Auth, Cookie, and Rate-Limiting Dependencies (`apps/backend/package.json`)**
   - *Conflict:* Currently only `cors`, `dotenv`, `express`, `helmet`, `mongoose`, and `zod` are installed. There is no `bcrypt`, `jsonwebtoken`, `cookie-parser`, or `express-rate-limit`.
   - *Minimal Resolution:* In Stage 3 Phase 1, install `bcrypt`, `jsonwebtoken`, `cookie-parser`, and `express-rate-limit` (plus `@types/bcrypt`, `@types/jsonwebtoken`, `@types/cookie-parser`). Use Node's built-in `node:crypto` for CSPRNG refresh tokens and SHA-256/HMAC hashing (zero extra crypto dependency).

2. **Optional Database Bootstrapping vs. Stateful Auth (`apps/backend/src/config/database.ts`)**
   - *Conflict:* `connectDatabase()` intentionally allows the server to boot when `MONGODB_URI` is empty or unreachable so `GET /api/v1/health` reports `not_configured` / `error`. Auth endpoints require MongoDB (`users` and `sessions`), and calling Mongoose models while disconnected causes buffering timeouts or opaque `500` errors.
   - *Minimal Resolution:* Preserve graceful startup for `/api/v1/health`, and introduce a tiny `requireDatabase` middleware (checking `mongoose.connection.readyState === 1`) on `/auth/*`, `/admin/*`, and future protected routes that immediately returns `503 Service Unavailable` (`DATABASE_UNAVAILABLE`).

3. **Permissive `JWT_SECRET` and Single-Origin `FRONTEND_URL` (`apps/backend/src/config/env.ts`, `.env.example`)**
   - *Conflict:* `env.ts` currently defines `JWT_SECRET` as `.optional().default('')` and `FRONTEND_URL` as a single URL string (`cors({ origin: env.frontendUrl })`). Signing JWTs with an empty string fails or is insecure, and real deployments often need multiple allowed origins (e.g., `http://localhost:5173`, `http://127.0.0.1:5173`, staging/production domains).
   - *Minimal Resolution:* Keep `JWT_SECRET` in `.env.example` as the access-token secret (avoiding unnecessary breaking renames), enforce a minimum 32-character secret whenever auth endpoints sign/verify tokens (and fail-fast on startup in `NODE_ENV=production`), and replace single-string CORS with a comma-separated `CORS_ORIGINS` list (defaulting to `env.frontendUrl`) checked via an explicit origin allowlist callback.

4. **Axios Client Lacks `withCredentials` & Cross-Origin Cookie Nuances (`apps/frontend/src/services/apiClient.ts`)**
   - *Conflict:* `apiClient` currently omits `withCredentials: true`, so browsers will neither store nor send `HttpOnly` refresh cookies to `http://localhost:5000`. Additionally, in production, if frontend and backend are hosted on separate domains (cross-site), `SameSite=Lax` cookies will be blocked on `POST /api/v1/auth/refresh`.
   - *Minimal Resolution:* Set `withCredentials: true` on `apiClient`. Configure cookie attributes dynamically via environment:
     - Local Dev (`http://localhost:5173` -> `http://localhost:5000`, same-site): `HttpOnly; SameSite=Lax; Secure=false`.
     - Production Same-Site (e.g., `app.example.com` -> `api.example.com` or reverse proxy): `HttpOnly; SameSite=Lax; Secure=true`.
     - Production Cross-Site (distinct domains): `HttpOnly; SameSite=None; Secure=true` + `app.set('trust proxy', 1)`.

5. **React 19 `<StrictMode>` Double-Mount vs. Rotating Refresh Tokens (`apps/frontend/src/main.tsx`)**
   - *Conflict:* `main.tsx` wraps `<App />` in `<StrictMode>`. In React 19 development mode, mount effects execute twice. If `AuthProvider` triggers two concurrent `POST /api/v1/auth/refresh` requests on page load with the same rotating refresh token, the second request would be flagged as **token reuse** and revoke the user's session.
   - *Minimal Resolution:* Implement a module-scoped single-flight promise (`inFlightRefreshPromise`) in the frontend auth/refresh client so concurrent mount calls or parallel `401` retries share one HTTP request.

6. **Error Envelope Lacks Machine-Readable `code` (`apps/backend/src/utils/AppError.ts`, `apps/backend/src/types/api.ts`)**
   - *Conflict:* `AppError` and `ApiErrorResponse` only expose `{ status: 'error', message, errors? }`. The frontend needs deterministic error codes (e.g., `TOKEN_EXPIRED`, `RECRUITER_PENDING`, `ACCOUNT_SUSPENDED`) without brittle string parsing.
   - *Minimal Resolution:* Add an optional `code?: string` property to `AppError` and `ApiErrorResponse` while keeping all existing fields unchanged.

7. **Express v4 Runtime vs. `@types/express` v5 Type Package (`apps/backend/package.json`)**
   - *Observation/Conflict:* `dependencies.express` is `^4.21.2` while `devDependencies.@types/express` is `^5.0.1`. Express 5 types differ slightly from Express 4 runtime semantics (e.g., `req.query` mutability, async error forwarding).
   - *Minimal Resolution:* Continue using `asyncHandler` on all Express 4 async routes (do not rely on Express 5 implicit async error catching), avoid reassigning `req.query` unnecessarily, and align `@types/express` in a future maintenance pass if desired.

---

## 2. Authentication Lifecycle

The authentication architecture combines **stateless, short-lived JWT access tokens** (10–15 minutes, kept in frontend memory) with **stateful, rotating opaque refresh tokens** (stored as SHA-256/HMAC hashes in MongoDB `sessions` and delivered in `HttpOnly` cookies).

```text
User / Browser                    Frontend SPA (Memory)                 Backend API                      MongoDB Atlas
     |                                    |                                  |                                |
     |-- 1. Submit Login ---------------->|                                  |                                |
     |                                    |-- POST /api/v1/auth/login ------>|                                |
     |                                    |                                  |-- Verify bcrypt hash --------->|
     |                                    |                                  |-- Insert Session (tokenHash) ->|
     |                                    |<-- 200 { user, accessToken } ----|                                |
     |                                    |    Set-Cookie: js_refresh_token  |                                |
     |                                    |    (HttpOnly, Path=/api/v1/auth) |                                |
     |                                    |                                  |                                |
     |-- 2. Navigate / Fetch Data ------->|                                  |                                |
     |                                    |-- GET /api/v1/... -------------->|                                |
     |                                    |   Authorization: Bearer <JWT>    |-- Verify JWT + DB status ----->|
     |                                    |<-- 200 Data ---------------------|                                |
     |                                    |                                  |                                |
     |   [15 min passes or page reloads]  |                                  |                                |
     |-- 3. Reload Page / Access Exp ---->|                                  |                                |
     |                                    |-- POST /api/v1/auth/refresh ---->|                                |
     |                                    |   Cookie: js_refresh_token       |-- Lookup Session by hash ----->|
     |                                    |   Header: Origin + X-Requested.. |-- Atomic mark old 'rotated' -->|
     |                                    |                                  |-- Insert new Session in family>|
     |                                    |<-- 200 { user, accessToken } ----|                                |
     |                                    |    Set-Cookie: new refresh token |                                |
     |                                    |                                  |                                |
     |-- 4. Logout ---------------------->|                                  |                                |
     |                                    |-- POST /api/v1/auth/logout ----->|                                |
     |                                    |   Cookie: js_refresh_token       |-- Mark Session 'revoked' ----->|
     |<-- Redirect /login ----------------|<-- 200 + Clear-Cookie -----------|                                |
```

### Lifecycle States
1. **Unauthenticated:** No in-memory access token and no valid `js_refresh_token` cookie. User may only access public routes (`/`, `/login`, `/register`, `/api/v1/health`, and future public job listings).
2. **Hydrating (Frontend Boot):** On initial page load, `AuthProvider` calls `POST /api/v1/auth/refresh` once before rendering protected routes.
3. **Authenticated:** Frontend holds a short-lived access token in memory and user metadata in React state; Backend has an `active` session record in MongoDB.
4. **Access Expired -> Silent Refresh:** When an API call receives `401 TOKEN_EXPIRED` (or proactively just before expiry), the Axios interceptor performs a single-flight refresh, rotates the refresh token, stores the new access token in memory, and retries the failed API call transparently.
5. **Revoked / Terminated:** Triggered by explicit logout, `logout-all`, refresh-token reuse detection, password reset, or admin account suspension/disabling.

---

## 3. Registration and Login Workflows

### 3.1 Public Registration Workflow (`POST /api/v1/auth/register`)

1. **Pre-checks:**
   - `requireDatabase` confirms MongoDB is connected (`503` otherwise).
   - Rate limiter restricts registration bursts per IP.
2. **Input Validation (Zod):**
   - `fullName`: trimmed string, 2–100 characters.
   - `email`: trimmed, lowercased, valid email format, max 254 characters.
   - `password`: 8–72 characters (72-byte ceiling avoids silent `bcrypt` input truncation), requiring at least 1 uppercase letter, 1 lowercase letter, and 1 digit.
   - `role`: strictly `z.enum(['job_seeker', 'recruiter'])`. Any attempt to submit `role: 'admin'` fails Zod validation with `400 Validation failed`.
   - `companyName`: required (2–120 characters) when `role === 'recruiter'`; rejected/ignored for `job_seeker`.
   - `companyWebsite`: optional valid `http`/`https` URL when `role === 'recruiter'`.
   - `designation`: optional string (max 100 characters) when `role === 'recruiter'`.
   - Any client-supplied `recruiterStatus`, `accountStatus`, or `tokenVersion` fields are stripped by Zod (`strip` default) and never read.
3. **Uniqueness Check & Persistence:**
   - Check if `email` already exists; also handle MongoDB duplicate key error `11000` inside `errorHandler`/service to prevent race conditions (`409 EMAIL_ALREADY_EXISTS`).
   - Hash password with `bcrypt.hash(password, env.bcryptSaltRounds)` (recommended cost factor: `12` in production/development, `4` in automated tests).
   - Server assigns authoritative defaults:
     - `accountStatus = 'active'`
     - `tokenVersion = 0`
     - If `role === 'job_seeker'`: `recruiterStatus = null`, `recruiterProfile = undefined`.
     - If `role === 'recruiter'`: `recruiterStatus = 'pending'`, `recruiterProfile = { companyName, companyWebsite, designation }`.
4. **Initial Session Creation:**
   - Create an initial `Session` record (new `familyId`, hashed refresh token) and sign a short-lived JWT access token.
   - Set `js_refresh_token` `HttpOnly` cookie and return `201 Created` with `{ status: 'ok', data: { user, accessToken } }`.
   - *Design Note:* Returning an authenticated session on registration lets a `pending` recruiter immediately view their onboarding/approval-status screen (`/recruiter/status`) without re-entering credentials, while RBAC middleware strictly blocks them from publishing jobs or internships until an admin sets `recruiterStatus = 'approved'`.

> [!IMPORTANT]
> **Admin Account Creation Policy:** Admin accounts **must never** be created via `POST /api/v1/auth/register` or any public HTTP route. Initial admin accounts must be provisioned strictly via an offline CLI seed script (`seedAdmin.ts`) executed by an operator with direct environment access (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`) or via controlled administrative promotion tooling.

### 3.2 Login Workflow (`POST /api/v1/auth/login`)

1. **Pre-checks:** `requireDatabase` (`503` if disconnected) and brute-force rate limiter (per IP + normalized email).
2. **Input Validation (Zod):** `email` (trimmed, lowercased) and `password` (non-empty string, max 72 chars).
3. **Credential Verification (Timing-Safe):**
   - Query `User.findOne({ email }).select('+passwordHash')`.
   - If no user is found, perform a dummy `bcrypt.compare(password, DUMMY_BCRYPT_HASH)` before throwing `AppError('Invalid email or password', 401, true, 'INVALID_CREDENTIALS')` so response latency does not leak whether an email is registered.
   - Compare `password` with `user.passwordHash` via `bcrypt.compare`. On mismatch, return `401 INVALID_CREDENTIALS`.
4. **Account Status Enforcement (Post-Password Verification):**
   - Only *after* the password matches, check `user.accountStatus`:
     - `'suspended'` -> throw `403 ACCOUNT_SUSPENDED` (`"Your account has been suspended. Please contact support."`).
     - `'disabled'` -> throw `403 ACCOUNT_DISABLED` (`"Your account has been disabled."`).
   - Checking `accountStatus` after password verification avoids leaking account suspension state to unauthenticated attackers.
   - *Recruiter status on login:* Recruiters with `recruiterStatus === 'pending'` or `'rejected'` **are permitted** to log in (provided `accountStatus === 'active'`) so they can view their review status and rejection reason in the dashboard; publishing actions remain blocked (`403`).
5. **Session & Token Issuance:**
   - Generate `familyId = crypto.randomUUID()` and `rawRefreshToken = crypto.randomBytes(48).toString('base64url')`.
   - Compute `tokenHash = hashRefreshToken(rawRefreshToken)`.
   - Insert `Session` document (`userId`, `familyId`, `tokenHash`, `status: 'active'`, `userAgent`, `ipAddress`, `familyCreatedAt: now`, `expiresAt: now + REFRESH_TTL`).
   - Update `user.lastLoginAt = now`.
   - Sign JWT access token and set `js_refresh_token` cookie.
   - Return `200 OK` with sanitized `user` DTO and `accessToken`.

---

## 4. Token Lifecycle and Session Management

### 4.1 JWT Access Token Specification

| Property | Value / Policy | Rationale |
| --- | --- | --- |
| **Algorithm** | `HS256` (strictly enforced in `sign` and `verify`: `algorithms: ['HS256']`) | Prevents `alg: none` and asymmetric/symmetric key-confusion attacks. |
| **Lifetime (`exp`)** | `15m` (configurable between `10m` and `15m` via `JWT_ACCESS_EXPIRES_IN`) | Limits impact window if an access token is leaked from memory/network logs. |
| **Signing Secret** | `JWT_SECRET` (minimum 32 random bytes / 64 hex chars) | Strong cryptographic entropy; fails validation if empty or short. |
| **Issuer / Audience** | `iss: 'job-seeker-api'`, `aud: 'job-seeker-client'` | Prevents cross-service token replay. |
| **Payload Claims** | `{ sub: userId, role, sid: sessionId, tv: tokenVersion, iat, exp, iss, aud }` | Minimal claims; excludes email, PII, and mutable `recruiterStatus` so admin approvals/suspensions take effect immediately on DB check. |

### 4.2 Refresh Token & Cookie Specification

| Property | Value / Policy | Rationale |
| --- | --- | --- |
| **Token Format** | 48 random bytes (`crypto.randomBytes(48).toString('base64url')`, 384 bits entropy) | Opaque CSPRNG token; non-JWT so no claims leak and cannot be forged offline. |
| **Database Storage** | `HMAC-SHA256(REFRESH_TOKEN_PEPPER, rawToken)` (falls back to `SHA-256(rawToken)` if pepper unset) | Raw refresh tokens are never stored; deterministic digest allows O(1) unique index lookup (`{ tokenHash: 1 }`). |
| **Cookie Name** | `js_refresh_token` | Scoped to `/api/v1/auth` (note: `__Host-` prefix requires `Path=/`, which would unnecessarily transmit the refresh cookie on every non-auth `/api/v1/*` request). |
| **Cookie `Path`** | `/api/v1/auth` | Sent only to `/refresh`, `/logout`, and `/logout-all`, minimizing attack surface. |
| **Cookie `HttpOnly`** | `true` | Blocks `document.cookie` access from JavaScript / XSS payloads. |
| **Cookie `Secure`** | `false` in `development` (`http://localhost`); `true` in `production` (HTTPS) | Required by browsers for `localhost` HTTP dev; mandatory over TLS in production. |
| **Cookie `SameSite`** | `'lax'` in dev and same-site prod; `'none'` (with `Secure=true`) only if cross-site prod | Protects against casual CSRF while supporting SPA-to-API XHR requests. |
| **Cookie `Max-Age`** | `7 days` (configurable via `REFRESH_TOKEN_TTL_DAYS`) | Balances session continuity with bounded exposure. |
| **Family Max Lifetime** | `30 days` (`familyCreatedAt + 30d`) | Caps infinite sliding renewal across repeated rotations. |

### 4.3 Rotation & Reuse Detection Mechanics

Every `POST /api/v1/auth/refresh` follows a strict **single-use token family** protocol:

1. **Origin & CSRF Guard:** Verify `Origin` (or `Referer` origin) matches `CORS_ORIGINS` and custom header `X-Requested-With` is present.
2. **Cookie Lookup:** Extract `js_refresh_token` from `req.cookies`. If absent -> `401 REFRESH_TOKEN_MISSING`. Compute `tokenHash` and query `Session.findOne({ tokenHash })`. If not found -> clear cookie and return `401 INVALID_REFRESH_TOKEN`.
3. **Reuse Detection Check:**
   - If `session.status === 'rotated'` or `session.status === 'revoked'`:
     - Either an attacker replayed an already-rotated token, or a legitimate client used a token after an attacker stole and rotated it.
     - **Action:** Immediately revoke **all sessions in `session.familyId`** (`status = 'revoked'`, `revokedAt = now`, `revokedReason = 'reuse_detected'`).
     - Log a structured security alert (`event: 'refresh_token_reuse'`, `userId`, `familyId`, `ipAddress`, `userAgent`).
     - Clear `js_refresh_token` cookie (using identical `path`, `sameSite`, `secure`, `httpOnly` flags) and return `401 SESSION_COMPROMISED`.
4. **Expiry Check:**
   - If `session.expiresAt <= now` or `now > session.familyCreatedAt + MAX_FAMILY_LIFETIME`:
     - Mark session `revoked`, clear cookie, return `401 REFRESH_TOKEN_EXPIRED`.
5. **User & Account Status Check:**
   - Load `User` by `session.userId`.
   - If user does not exist or `user.accountStatus !== 'active'`:
     - Revoke all active sessions for `userId` (`revokedReason = 'account_suspended'`), clear cookie, return `403 ACCOUNT_SUSPENDED` / `ACCOUNT_DISABLED`.
6. **Atomic Rotation & New Session Creation:**
   - Execute `Session.findOneAndUpdate({ _id: session._id, status: 'active' }, { $set: { status: 'rotated', usedAt: now } })`.
   - If `findOneAndUpdate` returns `null` (a concurrent request won the race milliseconds earlier), treat as potential reuse/race -> revoke `familyId`, clear cookie, return `401 SESSION_COMPROMISED`.
   - Insert a new `Session` document with:
     - Same `userId`, `familyId`, and `familyCreatedAt`
     - `parentSessionId: session._id`
     - Newly generated `rawRefreshToken` -> new `tokenHash`
     - `expiresAt = min(now + REFRESH_TTL, familyCreatedAt + MAX_FAMILY_LIFETIME)`
   - Issue new short-lived JWT access token (`sid` = new `Session._id`, `tv = user.tokenVersion`) and set the rotated `js_refresh_token` cookie.

### 4.4 Session Revocation (Logout & Admin Actions)

- **Single Session Logout (`POST /api/v1/auth/logout`):**
  - Validates Origin/CSRF header. If `js_refresh_token` cookie is present, hashes it and marks the matching `Session` (and optionally its `familyId`) as `status: 'revoked'`, `revokedAt: now`, `revokedReason: 'logout'`.
  - Always clears the `js_refresh_token` cookie and returns `200 OK` (idempotent even if cookie is already missing/expired).
- **All-Device Logout (`POST /api/v1/auth/logout-all`):**
  - Requires valid JWT (`authenticate`) + Origin check.
  - Marks all `active` sessions for `req.user.id` as `revoked` (`revokedReason: 'logout_all'`), increments `user.tokenVersion` by `1` (immediately invalidating all outstanding 15-minute access tokens across devices), clears cookie, and returns `200 OK`.
- **Admin Suspension / Disabling:**
  - Setting `accountStatus` to `'suspended'` or `'disabled'` atomically increments `user.tokenVersion` and revokes all active `Session` records for that user (`revokedReason: 'account_suspended'`), ensuring immediate global lockout.

---

## 5. User and Session MongoDB Schemas

Both collections will be defined using Mongoose 8 (`mongoose.Schema`) inside `apps/backend/src/models/` with `timestamps: true` and strict TypeScript interfaces.

### 5.1 `User` Schema (`apps/backend/src/models/User.ts`, collection: `users`)

| Field | Type | Required | Default | Constraints / Validation |
| --- | --- | --- | --- | --- |
| `_id` | `ObjectId` | Auto | Auto | Primary key |
| `fullName` | `String` | Yes | — | `trim: true`, `minlength: 2`, `maxlength: 100` |
| `email` | `String` | Yes | — | `trim: true`, `lowercase: true`, `maxlength: 254`, email regex |
| `passwordHash` | `String` | Yes | — | `select: false` (excluded from queries & `toJSON`) |
| `role` | `String` | Yes | `'job_seeker'` | Enum: `['job_seeker', 'recruiter', 'admin']` |
| `accountStatus` | `String` | Yes | `'active'` | Enum: `['active', 'suspended', 'disabled']` |
| `recruiterProfile` | `Subdocument` | Conditional | `undefined` | Required `companyName` (`2..120`), optional `companyWebsite`, `designation` when `role === 'recruiter'` |
| `recruiterStatus` | `String \| null` | No | `null` | Enum: `['pending', 'approved', 'rejected', null]`; `'pending'` for new recruiters, `null` for other roles |
| `recruiterApproval` | `Subdocument` | No | `{ reviewedBy: null, reviewedAt: null, rejectionReason: null }` | `reviewedBy: ObjectId (ref User)`, `reviewedAt: Date`, `rejectionReason: String (max 500)` |
| `tokenVersion` | `Number` | Yes | `0` | Integer `>= 0`; incremented to revoke active JWTs |
| `lastLoginAt` | `Date \| null` | No | `null` | Updated on successful login |
| `createdAt` | `Date` | Auto | Auto | Managed by Mongoose `timestamps: true` |
| `updatedAt` | `Date` | Auto | Auto | Managed by Mongoose `timestamps: true` |

**`User` Indexes:**
- `{ email: 1 }` with `{ unique: true }` — enforces email uniqueness and fast login lookup.
- `{ role: 1, recruiterStatus: 1, createdAt: -1 }` — optimizes Admin pending/approved/rejected recruiter queue pagination.
- `{ accountStatus: 1 }` — supports admin user moderation filtering.

**Serialization Rule (`toJSON` / DTO mapper):**
- Never serialize `passwordHash`, `__v`, or internal security flags (`tokenVersion`) into API responses.

### 5.2 `Session` Schema (`apps/backend/src/models/Session.ts`, collection: `sessions`)

| Field | Type | Required | Default | Constraints / Validation |
| --- | --- | --- | --- | --- |
| `_id` | `ObjectId` | Auto | Auto | Primary key (referenced as `sid` in JWT) |
| `userId` | `ObjectId` | Yes | — | `ref: 'User'` |
| `familyId` | `String` | Yes | — | UUID v4 grouping rotated refresh tokens from one login |
| `parentSessionId` | `ObjectId \| null` | No | `null` | `ref: 'Session'`, traces rotation lineage |
| `tokenHash` | `String` | Yes | — | 64-char hex SHA-256 / HMAC-SHA256 digest of opaque token |
| `status` | `String` | Yes | `'active'` | Enum: `['active', 'rotated', 'revoked']` |
| `usedAt` | `Date \| null` | No | `null` | Timestamp when rotated |
| `revokedAt` | `Date \| null` | No | `null` | Timestamp when revoked |
| `revokedReason` | `String \| null` | No | `null` | Enum: `['logout', 'logout_all', 'reuse_detected', 'admin_action', 'account_suspended', 'password_changed', null]` |
| `userAgent` | `String` | No | `''` | Truncated to `maxlength: 512` |
| `ipAddress` | `String` | No | `''` | Normalized client IP (`maxlength: 64`) |
| `familyCreatedAt` | `Date` | Yes | — | Fixed origin timestamp of login family (enforces absolute 30d cap) |
| `expiresAt` | `Date` | Yes | — | Expiry timestamp (`familyCreatedAt` cap or `now + REFRESH_TTL`) |
| `createdAt` | `Date` | Auto | Auto | Managed by Mongoose `timestamps: true` |
| `updatedAt` | `Date` | Auto | Auto | Managed by Mongoose `timestamps: true` |

**`Session` Indexes:**
- `{ tokenHash: 1 }` with `{ unique: true }` — O(1) token verification and uniqueness guarantee.
- `{ userId: 1, status: 1 }` — fast active-session lookup for `logout-all` and account suspension.
- `{ familyId: 1 }` — fast family-wide revocation on reuse detection.
- `{ expiresAt: 1 }` with `{ expireAfterSeconds: 0 }` — MongoDB TTL index for automatic purge of expired sessions.

---

## 6. Role and Permission Matrix

| Capability / Resource | Guest (Unauth) | `job_seeker` (active) | `recruiter` (`pending`) | `recruiter` (`approved`) | `recruiter` (`rejected`) | `admin` (active) | Any Role (`suspended` / `disabled`) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Health check (`GET /api/v1/health`) | Allow | Allow | Allow | Allow | Allow | Allow | Allow |
| Browse public jobs *(future)* | Allow | Allow | Allow | Allow | Allow | Allow | N/A (unauth only) |
| Register as `job_seeker` or `recruiter` | Allow | N/A | N/A | N/A | N/A | N/A | N/A |
| Register as `admin` publicly | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** | **Deny (400)** |
| Login (`POST /auth/login`) | Allow | Allow | Allow | Allow | Allow | Allow | **Deny (403)** |
| Refresh / Logout / View `GET /auth/me` | Allow (cookie) / Deny | Allow | Allow | Allow | Allow | Allow | **Deny (403)** |
| Logout All (`POST /auth/logout-all`) | **Deny (401)** | Allow | Allow | Allow | Allow | Allow | **Deny (403)** |
| Manage candidate profile & apply *(future)* | **Deny (401)** | Allow | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Deny (403)** |
| View own recruiter approval status | **Deny (401)** | **Deny (403)** | Allow | Allow | Allow | **Deny (403)** | **Deny (403)** |
| Publish / edit / close jobs & internships *(future)* | **Deny (401)** | **Deny (403)** | **Deny (403)** | **Allow** | **Deny (403)** | **Deny (403)** *(or admin moderation only)* | **Deny (403)** |
| Review applications on own jobs *(future)* | **Deny (401)** | **Deny (403)** | **Deny (403)** | **Allow** | **Deny (403)** | **Deny (403)** | **Deny (403)** |
| List / filter recruiters (`GET /admin/recruiters`) | **Deny (401)** | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Allow** | **Deny (403)** |
| Approve / reject recruiters (`PATCH /admin/recruiters/:id/*`) | **Deny (401)** | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Allow** | **Deny (403)** |
| Suspend / activate / disable users (`PATCH /admin/users/:id/status`) | **Deny (401)** | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Deny (403)** | **Allow** *(except self)* | **Deny (403)** |

---

## 7. Recruiter Approval & Admin Authorization Rules

### 7.1 Recruiter Status State Machine

```text
  [Public Recruiter Registration]
                 |
                 v
           +-----------+   Admin Approves    +------------+
           |  pending  | ------------------> |  approved  |
           +-----------+                     +------------+
                 |                                 |
    Admin Rejects|                    Admin Revokes| (Rejects)
                 v                                 v
           +-----------+   Admin Approves    +------------+
           |  rejected | ------------------> | (rejected) |
           +-----------+   (Re-review)       +------------+
```

### 7.2 Enforcement Rules

1. **Default Assignment:** Every newly registered recruiter receives `recruiterStatus = 'pending'` unconditionally on the server.
2. **Publishing Gate (`requireApprovedRecruiter` middleware):**
   - Applied after `authenticate` and `requireRoles('recruiter')` on all opportunity-publishing routes (e.g., `POST /api/v1/jobs`, `PATCH /api/v1/jobs/:id`, `PATCH /api/v1/jobs/:id/publish`).
   - Reads the fresh `User` record attached by `authenticate` (never trusting stale client state or JWT-only claims):
     - If `recruiterStatus === 'pending'`: return `403 Forbidden` with `code: 'RECRUITER_PENDING'`, message: `"Your recruiter account is pending admin approval before you can publish opportunities."`
     - If `recruiterStatus === 'rejected'`: return `403 Forbidden` with `code: 'RECRUITER_REJECTED'`, message: `"Your recruiter verification was rejected and cannot publish opportunities."`
     - Only if `recruiterStatus === 'approved'` does execution continue.
3. **Admin Approval & Rejection Rules:**
   - Only `role === 'admin'` with `accountStatus === 'active'` may invoke `/api/v1/admin/*` routes.
   - Target user must exist and have `role === 'recruiter'` (otherwise `404 USER_NOT_FOUND` or `400 NOT_A_RECRUITER`).
   - Approving sets `recruiterStatus = 'approved'`, `recruiterApproval = { reviewedBy: adminId, reviewedAt: now, rejectionReason: null }`.
   - Rejecting requires/accepts an optional or minimum-length `reason` (`3..500` chars recommended, required in API schema for audit clarity), sets `recruiterStatus = 'rejected'`, and records `reviewedBy`, `reviewedAt`, and `rejectionReason`.
   - Approval/rejection does **not** require revoking the recruiter's session; because `authenticate` queries current user status from MongoDB, the newly approved or rejected status takes effect on the recruiter's very next API request.
4. **Admin Account Safeguards:**
   - No public endpoint can assign `role: 'admin'`.
   - An admin **cannot** suspend, disable, or demote their own `userId` (`400 CANNOT_MODIFY_SELF_STATUS`) to prevent accidental total admin lockout.
   - Suspending or disabling a user increments `tokenVersion` and revokes all active `Session` documents for that user.

### 7.3 Middleware Composition Pattern

```text
Public Route:           [validateRequest] -> [controller]
Authenticated Route:    [requireDatabase] -> [authenticate] -> [controller]
Job Seeker Route:       [requireDatabase] -> [authenticate] -> [requireRoles('job_seeker')] -> [controller]
Recruiter Publish:      [requireDatabase] -> [authenticate] -> [requireRoles('recruiter')] -> [requireApprovedRecruiter] -> [controller]
Admin Route:            [requireDatabase] -> [authenticate] -> [requireRoles('admin')] -> [validateRequest] -> [controller]
```

---

## 8. API Specification (`/api/v1`)

All endpoints follow the existing `apps/backend` conventions (`docs/API_DOCUMENTATION.md`):
- Base Path: `/api/v1`
- Success envelope: `{ "status": "ok", "data": { ... } }` (consistent with `status: "ok"` in `/api/v1/health`)
- Error envelope: `{ "status": "error", "message": "...", "code"?: "...", "errors"?: { "field": ["..."] } }`
- Auth responses include `Cache-Control: no-store` and `Pragma: no-cache`.

### 8.1 Standardized User DTO (Never Includes `passwordHash` or `tokenVersion`)

```json
{
  "id": "6745a1b2c3d4e5f600000001",
  "fullName": "Aarav Mehta",
  "email": "aarav@acme.example",
  "role": "recruiter",
  "accountStatus": "active",
  "recruiterStatus": "pending",
  "recruiterProfile": {
    "companyName": "Acme Labs",
    "companyWebsite": "https://acme.example",
    "designation": "Talent Lead"
  },
  "recruiterApproval": {
    "reviewedAt": null,
    "rejectionReason": null
  },
  "lastLoginAt": "2026-11-26T05:00:00.000Z",
  "createdAt": "2026-11-26T05:00:00.000Z"
}
```
*(For `job_seeker` and `admin`, `recruiterStatus` is `null` and `recruiterProfile` / `recruiterApproval` are `null` or omitted.)*

---

### 8.2 `POST /api/v1/auth/register`

- **Auth:** Public (Rate-limited; `requireDatabase`)
- **Request Body:**
  ```json
  {
    "fullName": "Aarav Mehta",
    "email": "aarav@acme.example",
    "password": "StrongPassword1",
    "role": "recruiter",
    "companyName": "Acme Labs",
    "companyWebsite": "https://acme.example",
    "designation": "Talent Lead"
  }
  ```
  - `companyName` required if `role === "recruiter"`; omitted/disallowed for `"job_seeker"`.
- **Success Response (`201 Created`) + `Set-Cookie: js_refresh_token=...`:**
  ```json
  {
    "status": "ok",
    "data": {
      "user": { "...UserDTO..." },
      "accessToken": "<jwt_access_token>"
    }
  }
  ```
- **Error Cases:**
  - `400 VALIDATION_ERROR`: Missing/weak password, invalid email, missing `companyName` for recruiter, or invalid `role` (including `role: "admin"`).
  - `409 EMAIL_ALREADY_EXISTS`: Account with normalized email already registered.
  - `429 RATE_LIMIT_EXCEEDED`: Too many registration attempts from IP.
  - `503 DATABASE_UNAVAILABLE`: MongoDB is not connected.

---

### 8.3 `POST /api/v1/auth/login`

- **Auth:** Public (Rate-limited; `requireDatabase`)
- **Request Body:**
  ```json
  {
    "email": "aarav@acme.example",
    "password": "StrongPassword1"
  }
  ```
- **Success Response (`200 OK`) + `Set-Cookie: js_refresh_token=...`:**
  ```json
  {
    "status": "ok",
    "data": {
      "user": { "...UserDTO..." },
      "accessToken": "<jwt_access_token>"
    }
  }
  ```
- **Error Cases:**
  - `400 VALIDATION_ERROR`: Malformed email or missing password.
  - `401 INVALID_CREDENTIALS`: Unknown email or incorrect password (timing-safe).
  - `403 ACCOUNT_SUSPENDED` / `ACCOUNT_DISABLED`: Valid credentials, but `accountStatus !== 'active'`.
  - `429 RATE_LIMIT_EXCEEDED`: Too many failed login attempts.
  - `503 DATABASE_UNAVAILABLE`: MongoDB is not connected.

---

### 8.4 `POST /api/v1/auth/refresh`

- **Auth:** `HttpOnly` cookie `js_refresh_token` + CSRF/Origin validation (`requireDatabase`, rate-limited)
- **Request Headers:** `Origin` (validated against `CORS_ORIGINS`), `X-Requested-With: XMLHttpRequest`
- **Request Body:** None (`{}` optional)
- **Success Response (`200 OK`) + rotated `Set-Cookie: js_refresh_token=...`:**
  ```json
  {
    "status": "ok",
    "data": {
      "user": { "...UserDTO..." },
      "accessToken": "<new_jwt_access_token>"
    }
  }
  ```
- **Error Cases:**
  - `401 REFRESH_TOKEN_MISSING`: Cookie absent.
  - `401 INVALID_REFRESH_TOKEN`: Hash not found in `sessions`.
  - `401 REFRESH_TOKEN_EXPIRED`: Session or family lifetime exceeded (cookie cleared).
  - `401 SESSION_COMPROMISED`: Rotated or revoked token reused — entire token family revoked (cookie cleared).
  - `403 ACCOUNT_SUSPENDED` / `ACCOUNT_DISABLED`: User account no longer active (sessions revoked, cookie cleared).
  - `403 CSRF_ORIGIN_MISMATCH`: Missing/disallowed `Origin` or missing CSRF header.
  - `503 DATABASE_UNAVAILABLE`: MongoDB is not connected.

---

### 8.5 `POST /api/v1/auth/logout`

- **Auth:** `HttpOnly` cookie `js_refresh_token` + CSRF/Origin validation (`requireDatabase`)
- **Success Response (`200 OK`) + `Clear-Cookie: js_refresh_token`:**
  ```json
  {
    "status": "ok",
    "data": {
      "message": "Logged out successfully"
    }
  }
  ```
- **Error Cases:**
  - `403 CSRF_ORIGIN_MISMATCH`: Disallowed `Origin` or missing CSRF header.
  - `503 DATABASE_UNAVAILABLE`: MongoDB is not connected (note: cookie is still cleared on client if reachable).

---

### 8.6 `POST /api/v1/auth/logout-all`

- **Auth:** `Bearer <accessToken>` (`authenticate`) + CSRF/Origin validation (`requireDatabase`)
- **Action:** Revokes all `active` sessions for `req.user.id`, increments `user.tokenVersion`, clears `js_refresh_token` cookie.
- **Success Response (`200 OK`) + `Clear-Cookie: js_refresh_token`:**
  ```json
  {
    "status": "ok",
    "data": {
      "message": "All active sessions have been revoked"
    }
  }
  ```
- **Error Cases:**
  - `401 TOKEN_MISSING` / `TOKEN_INVALID` / `TOKEN_EXPIRED` / `TOKEN_REVOKED`
  - `403 ACCOUNT_SUSPENDED` / `ACCOUNT_DISABLED` / `CSRF_ORIGIN_MISMATCH`

---

### 8.7 `GET /api/v1/auth/me`

- **Auth:** `Bearer <accessToken>` (`authenticate`, `requireDatabase`)
- **Success Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "data": {
      "user": { "...UserDTO..." }
    }
  }
  ```
- **Error Cases:**
  - `401 TOKEN_MISSING` / `TOKEN_INVALID` / `TOKEN_EXPIRED` / `TOKEN_REVOKED`
  - `403 ACCOUNT_SUSPENDED` / `ACCOUNT_DISABLED`

---

### 8.8 `GET /api/v1/admin/recruiters`

- **Auth:** `Bearer <accessToken>` -> `authenticate` -> `requireRoles('admin')`
- **Query Params (Zod):**
  - `status`: optional `'pending' | 'approved' | 'rejected'` (default `'pending'`)
  - `search`: optional string (matches `fullName`, `email`, or `recruiterProfile.companyName` via escaped regex)
  - `page`: coerced int `>= 1` (default `1`)
  - `limit`: coerced int `1..50` (default `20`)
- **Success Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "data": {
      "items": [ { "...UserDTO..." } ],
      "pagination": {
        "page": 1,
        "limit": 20,
        "total": 1,
        "totalPages": 1
      }
    }
  }
  ```
- **Error Cases:** `400 VALIDATION_ERROR`, `401` (unauthenticated), `403 FORBIDDEN` (non-admin or suspended admin).

---

### 8.9 `PATCH /api/v1/admin/recruiters/:userId/approve`

- **Auth:** `Bearer <accessToken>` -> `authenticate` -> `requireRoles('admin')`
- **Params (Zod):** `userId` (24-char MongoDB ObjectId string)
- **Success Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "data": {
      "user": { "...UserDTO with recruiterStatus: 'approved'..." }
    }
  }
  ```
- **Error Cases:**
  - `400 INVALID_ID` / `NOT_A_RECRUITER`
  - `401` (unauthenticated)
  - `403 FORBIDDEN` (non-admin)
  - `404 USER_NOT_FOUND`

---

### 8.10 `PATCH /api/v1/admin/recruiters/:userId/reject`

- **Auth:** `Bearer <accessToken>` -> `authenticate` -> `requireRoles('admin')`
- **Params (Zod):** `userId` (ObjectId)
- **Request Body (Zod):**
  ```json
  {
    "reason": "Unable to verify company domain or hiring authority."
  }
  ```
  - `reason`: trimmed string, `3..500` characters.
- **Success Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "data": {
      "user": { "...UserDTO with recruiterStatus: 'rejected'..." }
    }
  }
  ```
- **Error Cases:** `400 VALIDATION_ERROR` / `NOT_A_RECRUITER`, `401`, `403`, `404 USER_NOT_FOUND`.

---

### 8.11 `PATCH /api/v1/admin/users/:userId/status`

- **Auth:** `Bearer <accessToken>` -> `authenticate` -> `requireRoles('admin')`
- **Params (Zod):** `userId` (ObjectId)
- **Request Body (Zod):**
  ```json
  {
    "accountStatus": "suspended"
  }
  ```
  - `accountStatus`: `'active' | 'suspended' | 'disabled'`
- **Side Effects:** If `'suspended'` or `'disabled'`, increments `user.tokenVersion` and revokes all active `Session` documents for `userId`.
- **Success Response (`200 OK`):** `{ "status": "ok", "data": { "user": { "...UserDTO..." } } }`
- **Error Cases:** `400 CANNOT_MODIFY_SELF_STATUS` / `VALIDATION_ERROR`, `401`, `403`, `404 USER_NOT_FOUND`.

---

## 9. Frontend Integration Strategy (`apps/frontend`)

### 9.1 In-Memory Token Store & Axios Interceptors

To keep the JWT access token out of `localStorage` and `sessionStorage`:

1. **Memory Token Holder (`apps/frontend/src/services/tokenStore.ts`):**
   - Stores `let accessToken: string | null = null` in a private module closure with `getAccessToken()`, `setAccessToken(token)`, and `clearAccessToken()`.
   - Never persists to `localStorage`, `sessionStorage`, or `document.cookie`.
2. **Axios Client (`apps/frontend/src/services/apiClient.ts`):**
   - Configure `withCredentials: true` and default header `'X-Requested-With': 'XMLHttpRequest'`.
   - **Request Interceptor:** Reads `getAccessToken()`; if non-null, sets `config.headers.Authorization = 'Bearer ' + token`.
   - **Response Interceptor (Single-Flight Refresh):**
     - On `401` error where `config._retry !== true` and `config.url` is not `/auth/login`, `/auth/register`, or `/auth/refresh`:
       - Calls `refreshAccessToken()` which uses a shared module-level `let refreshPromise: Promise<string | null> | null = null`.
       - Multiple concurrent `401` API calls await the **same** `refreshPromise`, preventing duplicate refresh requests from triggering server-side reuse detection.
       - If refresh succeeds, updates `setAccessToken(newToken)`, marks `config._retry = true`, updates the `Authorization` header, and retries the original request.
       - If refresh fails (`401`/`403`), calls `clearAccessToken()` and invokes an `onUnauthorized` callback registered by `AuthProvider` to clear React user state and route to `/login`.

### 9.2 `AuthContext` & `useAuth` Hook

- **Location:** `apps/frontend/src/context/AuthContext.tsx` and `apps/frontend/src/hooks/useAuth.ts`.
- **State Exposed:**
  - `user: AuthUser | null`
  - `isAuthenticated: boolean` (`user !== null`)
  - `isInitializing: boolean` (starts `true` while initial hydration runs)
  - `login(payload)`, `register(payload)`, `logout()`, `logoutAll()`, `refreshUser()`
- **Startup Hydration (`useEffect` on mount):**
  - Calls the same single-flight `refreshSession()` helper (`POST /api/v1/auth/refresh`).
  - Because `main.tsx` uses React `<StrictMode>`, sharing the single-flight `refreshPromise` ensures the double-invoked effect in development sends **only one** `/auth/refresh` request.
  - On success: sets `accessToken` in memory store and `user` in context; sets `isInitializing = false`.
  - On `401` (no cookie / expired session): leaves `user = null` without displaying an error banner; sets `isInitializing = false`.

### 9.3 Protected Routes, Role Guards & Recruiter Status UX

Implemented in `apps/frontend/src/routes/AppRouter.tsx` using dedicated guard components:

1. **`ProtectedRoute`:**
   - If `isInitializing` is `true`, renders a full-page loading indicator (prevents premature redirect to `/login` on browser refresh of deep links).
   - If `!isAuthenticated`, redirects to `/login` with `state={{ from: location }}`.
   - Otherwise renders `<Outlet />`.
2. **`RoleRoute` (`allowedRoles: UserRole[]`):**
   - Assumes `ProtectedRoute` has already verified authentication.
   - If `!allowedRoles.includes(user.role)`, renders a `403` / Unauthorized view or redirects to the user's role home.
3. **`ApprovedRecruiterRoute`:**
   - Used for opportunity creation/publishing routes (e.g., `/recruiter/jobs/new`).
   - Allows access only when `user.role === 'recruiter' && user.recruiterStatus === 'approved'`.
   - If `recruiterStatus === 'pending'` or `'rejected'`, renders/redirects to `/recruiter/status` showing the verification banner (`pending` review notice or `rejected` with `rejectionReason`).
4. **`PublicOnlyRoute`:**
   - Wraps `/login` and `/register`; redirects authenticated users to their role dashboard (`/dashboard`, `/recruiter`, or `/admin`).

---

## 10. Security Controls & Risk Analysis

### 10.1 Environment-Aware Cookie & CORS Matrix

| Environment | Frontend Origin | Backend API | `Secure` | `SameSite` | `Path` | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| **Local Development** | `http://localhost:5173` | `http://localhost:5000/api/v1` | `false` | `'lax'` | `/api/v1/auth` | Same-site across ports on `localhost`; keep both on `localhost` (not mixed `127.0.0.1` + `localhost`). |
| **Production (Same-Site)** | `https://app.domain.com` | `https://api.domain.com/api/v1` | `true` | `'lax'` | `/api/v1/auth` | Set `app.set('trust proxy', 1)` behind TLS load balancer/reverse proxy. |
| **Production (Cross-Site)** | `https://frontend.vercel.app` | `https://api.render.com/api/v1` | `true` | `'none'` | `/api/v1/auth` | Required when frontend and backend use different registrable domains; pair with strict `Origin` + `X-Requested-With` CSRF check. |

### 10.2 CSRF & Origin Validation on Cookie Endpoints

Because `js_refresh_token` is transmitted automatically by the browser on `/api/v1/auth/refresh`, `/api/v1/auth/logout`, and `/api/v1/auth/logout-all`:
1. **Strict Origin Check:** Middleware `verifyCsrfOrigin` inspects `req.headers.origin` (or parses origin from `req.headers.referer` if `Origin` is absent in same-origin edge cases) and rejects requests not matching `CORS_ORIGINS` with `403 CSRF_ORIGIN_MISMATCH`.
2. **Custom Header Requirement:** Require `X-Requested-With: XMLHttpRequest` (or `application/json` content-type) on cookie-authenticated `POST` endpoints. Browsers cannot send custom headers cross-origin without passing CORS preflight, neutralizing simple HTML `<form>` CSRF attacks even when `SameSite=None` is used.
3. **CORS Allowlist:** Replace single-origin `cors({ origin: env.frontendUrl })` with an explicit allowlist callback (`CORS_ORIGINS`), `credentials: true`, and `allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']`.

### 10.3 Risk Register & Mitigations

| Risk / Threat | Impact | Mitigation |
| --- | --- | --- |
| **XSS Token Theft** | Attacker steals long-lived credentials | Access tokens live only in JS closure memory (never `localStorage`); refresh tokens sit in `HttpOnly` cookies; `helmet()` hardens headers. |
| **Refresh Token Theft / Replay** | Persistent unauthorized session | Single-use rotation on every `/refresh`; SHA-256/HMAC hashing in MongoDB; reuse detection revokes the entire `familyId` immediately. |
| **CSRF on Cookie Endpoints** | Attacker forces token refresh or logout | `SameSite` cookie policy + `Origin`/`Referer` allowlist validation + `X-Requested-With` header check + `CORS_ORIGINS` restriction. |
| **Credential Stuffing / Brute Force** | Account takeover via guessed passwords | `bcrypt` (cost 12) + `express-rate-limit` on `/auth/login`, `/auth/register`, `/auth/refresh` + timing-safe unknown-email dummy compare. |
| **Privilege Escalation (`admin` / `approved` spoofing)** | Attacker registers as admin or bypasses recruiter gate | Zod `role` enum excludes `admin`; server ignores client status fields; `authenticate` reads fresh `role`, `recruiterStatus`, `accountStatus`, `tokenVersion` from DB. |
| **Suspended User Retains Access** | Suspended user keeps calling API for 15m | Admin suspension increments `tokenVersion` and revokes all active `Session` records; `authenticate` verifies `payload.tv === user.tokenVersion` and `accountStatus === 'active'`. |
| **Bcrypt 72-Byte Silent Truncation** | Passwords >72 bytes share prefix collisions | Enforce `max(72)` characters in Zod password schema so users are notified rather than silently truncated. |
| **Concurrent Tab Refresh Race** | False-positive reuse detection revoking user | Frontend single-flight `refreshPromise` deduplicates calls; backend atomic `findOneAndUpdate({ _id, status: 'active' })` guarantees single-winner transition. |
| **NoSQL Operator Injection** | Auth bypass via `$ne` / `$gt` JSON payloads | Strict Zod `.parse()` on `body`/`query`/`params` before reaching controllers; explicit field selection; Mongoose `sanitizeFilter`. |
| **Database Disconnected During Auth** | Hanging requests or unhandled `500`s | `requireDatabase` middleware checks `mongoose.connection.readyState === 1` and returns clean `503`. |

---

## 11. Test Plan

### 11.1 Backend Unit & Integration Tests (`apps/backend`)

Recommended stack for Stage 3: `vitest` (or `jest`), `supertest`, and `mongodb-memory-server` (no live Atlas credentials needed in CI).

1. **Unit Tests:**
   - Zod schemas (`registerSchema`, `loginSchema`, `rejectRecruiterSchema`, `updateUserStatusSchema`) — valid inputs, `role: 'admin'` rejection, missing `companyName` for recruiter, >72-char password rejection.
   - Crypto/JWT helpers — `bcrypt` hash & compare, JWT `HS256` signing/expiry/`iss`/`aud` rejection, refresh token SHA-256/HMAC determinism.
   - Middleware — `verifyCsrfOrigin`, `requireRoles`, `requireApprovedRecruiter`, `requireDatabase`.
2. **Integration Tests (`supertest` against `createApp()`):**
   - **Registration:** `job_seeker` (`recruiterStatus === null`), `recruiter` (`recruiterStatus === 'pending'`), `admin` rejected (`400`), duplicate email (`409`), `passwordHash` absent in JSON response.
   - **Login:** Valid login sets `HttpOnly` cookie and returns `accessToken`; wrong password/unknown email returns `401`; `suspended`/`disabled` account returns `403` only on valid password; `pending`/`rejected` recruiter login succeeds (`200`).
   - **Protected Endpoints:** Missing/malformed/expired/tampered JWT returns `401`; valid JWT populates `GET /auth/me`.
   - **Token Rotation & Reuse Detection:**
     - `POST /auth/refresh` returns new `accessToken` and new cookie; DB marks old `Session` as `rotated`.
     - Replaying the old refresh token returns `401 SESSION_COMPROMISED` and revokes the entire `familyId` (subsequent refresh with the *new* token also fails with `401`).
   - **CSRF / Origin Enforcement:** `POST /auth/refresh` and `POST /auth/logout` from disallowed `Origin` or missing `X-Requested-With` fail with `403`.
   - **Logout & Logout-All:** `logout` revokes current session and clears cookie; `logout-all` increments `tokenVersion` so existing unexpired access tokens immediately return `401`.
   - **Recruiter Approval & Admin RBAC:**
     - `job_seeker` and `recruiter` calling `/api/v1/admin/*` receive `403`.
     - Admin lists pending recruiters, approves recruiter (`recruiterStatus -> 'approved'`), rejects recruiter with reason (`recruiterStatus -> 'rejected'`).
     - Test stub/guard for `requireApprovedRecruiter`: blocks `pending` (`RECRUITER_PENDING`) and `rejected` (`RECRUITER_REJECTED`), allows `approved`.
     - Admin suspending user revokes sessions and invalidates active JWTs immediately; admin self-suspension returns `400`.

### 11.2 Frontend Tests (`apps/frontend`)

Recommended stack for Stage 3: `vitest`, `@testing-library/react`, `msw`.

1. **`AuthContext` & `apiClient`:**
   - Mount hydration under `<StrictMode>` issues only **one** `POST /auth/refresh` request.
   - Concurrent `401` API responses trigger one refresh and successfully retry all queued requests.
   - Failed refresh clears memory token and transitions `isAuthenticated` to `false`.
   - Assert `localStorage` and `sessionStorage` remain empty throughout login, refresh, and logout.
2. **Route Guards & UI Flows:**
   - `ProtectedRoute` shows loading state while `isInitializing`, redirects guests to `/login`.
   - `RoleRoute` blocks wrong roles; `ApprovedRecruiterRoute` shows approval status banner for `pending`/`rejected` recruiters.
   - Registration form conditionally requires `companyName` when `recruiter` is selected and never exposes an `admin` role option.

---

## 12. Incremental Implementation Phases (Stage 3 Roadmap)

| Phase | Scope | Deliverables | Verification Gate |
| --- | --- | --- | --- |
| **Phase 1: Backend Foundation & Config** | Dependencies, env, error codes, DB guard, CORS/cookie/CSRF middleware | Install `bcrypt`, `jsonwebtoken`, `cookie-parser`, `express-rate-limit`; update `env.ts`, `.env.example`, `AppError.ts`, `app.ts`, `requireDatabase.ts`, `csrfOrigin.ts` | `npm run typecheck` & `GET /api/v1/health` still passes without `MONGODB_URI` |
| **Phase 2: Database Models & Admin Seed** | MongoDB schemas, indexes, offline seed | `models/User.ts`, `models/Session.ts`, `scripts/seedAdmin.ts` | Typecheck passes; schema indexes & seed script verified against local/Atlas DB |
| **Phase 3: Core Auth Endpoints** | Register, Login, Refresh, Logout, Logout-All, Me | `validators/authValidators.ts`, `utils/tokens.ts`, `services/authService.ts`, `controllers/authController.ts`, `routes/authRoutes.ts` | Integration tests pass for register, login, rotation, reuse detection, logout |
| **Phase 4: RBAC & Admin Approval** | Auth/RBAC middleware & admin endpoints | `middleware/authenticate.ts`, `middleware/authorize.ts`, `validators/adminValidators.ts`, `services/adminService.ts`, `controllers/adminController.ts`, `routes/adminRoutes.ts` | Integration tests pass for RBAC, recruiter approval/rejection, user suspension |
| **Phase 5: Frontend Auth Integration** | Memory token store, Axios refresh interceptor, `AuthContext`, route guards | `tokenStore.ts`, `apiClient.ts`, `AuthContext.tsx`, `useAuth.ts`, route guards, Login/Register/RecruiterStatus/Admin pages | `npm run typecheck`, `npm run lint`, `npm run build`, frontend Vitest suite pass |
| **Phase 6: Verification & Docs Sync** | End-to-end smoke test & update living docs | Update `docs/API_DOCUMENTATION.md`, `docs/DATABASE_SCHEMA.md`, `docs/DEVELOPMENT_GUIDE.md` | Full test suite + manual browser cookie/CORS verification in dev |
