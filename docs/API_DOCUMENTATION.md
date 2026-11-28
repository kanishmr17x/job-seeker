# API Documentation — JOB SEEKER

- **API Base URL:** `http://localhost:5000/api/v1`
- **AI Service Base URL:** `http://localhost:8000`
- **Phase 1 Status:** Health & Core Authentication Endpoints Fully Implemented.

---

## 1. Response Formats

### 1.1 Standard Success Envelope
All business endpoints return JSON with HTTP status 200 or 201:
```json
{
  "success": true,
  "message": "Operation completed successfully.",
  "data": { ... }
}
```

### 1.2 Standard Error Envelope
All error responses return structured JSON:
```json
{
  "success": false,
  "status": "error",
  "message": "Readable error message describing the issue.",
  "code": "ERROR_CODE",
  "errors": {
    "fieldName": ["Validation message"]
  }
}
```

Common error codes:
- `VALIDATION_ERROR` (400) — Input payload failed Zod schema validation.
- `INVALID_CREDENTIALS` (401) — Incorrect email or password (timing-safe).
- `TOKEN_MISSING` (401) — Missing `Authorization: Bearer <token>` header.
- `TOKEN_EXPIRED` (401) — Access token has expired (client should refresh).
- `TOKEN_INVALID` (401) — Access token signature is corrupted or invalid.
- `TOKEN_REVOKED` (401) — Access token belongs to a revoked session or superseded `tokenVersion`.
- `REFRESH_TOKEN_MISSING` (401) — `js_refresh_token` cookie absent.
- `REFRESH_TOKEN_EXPIRED` (401) — Refresh session has expired.
- `SESSION_COMPROMISED` (401) — Refresh token reuse detected; entire token family revoked.
- `FORBIDDEN` (403) — Insufficient permissions for user role.
- `ACCOUNT_SUSPENDED` (403) — User account has been suspended by an administrator.
- `ACCOUNT_DISABLED` (403) — User account has been disabled.
- `CSRF_ORIGIN_MISMATCH` (403) — Browser Origin/Referer does not match allowed CORS origins.
- `EMAIL_ALREADY_EXISTS` (409) — An account with the submitted email already exists.
- `DATABASE_UNAVAILABLE` (503) — MongoDB is not connected; database-dependent route fail-fast.

---

## 2. Health & System Endpoints

### 2.1 Backend Health Check
- **Endpoint:** `GET /api/v1/health`
- **Auth:** Public
- **Description:** Reports backend operational status, API version, live MongoDB state, and current ISO-8601 timestamp.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "job-seeker-backend",
  "version": "v1",
  "environment": "development",
  "database": {
    "configured": true,
    "status": "connected"
  },
  "timestamp": "2026-11-26T09:30:00.000Z"
}
```

---

## 3. Authentication Endpoints (`/api/v1/auth`)

### 3.1 Register Candidate or Recruiter
- **Endpoint:** `POST /api/v1/auth/register`
- **Auth:** Public (Rate-limited, requires active database)
- **Cookie Set:** `js_refresh_token` (`HttpOnly`, `Path=/api/v1/auth`, `SameSite=lax`)

**Request Body (Job Seeker):**
```json
{
  "fullName": "Jane Doe",
  "email": "jane@example.com",
  "password": "Password123",
  "role": "job_seeker"
}
```

**Request Body (Recruiter):**
```json
{
  "fullName": "Alex Smith",
  "email": "alex@acme.example",
  "password": "Password123",
  "role": "recruiter",
  "companyName": "Acme Corporation",
  "companyWebsite": "https://acme.example",
  "designation": "Talent Lead"
}
```

*Note: Any attempt to register with `role: "admin"` returns `400 VALIDATION_ERROR`. Admin accounts can only be seeded via CLI.*

**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Registration successful.",
  "data": {
    "user": {
      "id": "6745a1b2c3d4e5f600000001",
      "fullName": "Jane Doe",
      "email": "jane@example.com",
      "role": "job_seeker",
      "accountStatus": "active",
      "recruiterStatus": null,
      "lastLoginAt": null,
      "createdAt": "2026-11-26T09:30:00.000Z",
      "updatedAt": "2026-11-26T09:30:00.000Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### 3.2 Login
- **Endpoint:** `POST /api/v1/auth/login`
- **Auth:** Public (Rate-limited, requires active database)
- **Cookie Set:** `js_refresh_token` (`HttpOnly`)

**Request Body:**
```json
{
  "email": "jane@example.com",
  "password": "Password123"
}
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Login successful.",
  "data": {
    "user": {
      "id": "6745a1b2c3d4e5f600000001",
      "fullName": "Jane Doe",
      "email": "jane@example.com",
      "role": "job_seeker",
      "accountStatus": "active",
      "recruiterStatus": null,
      "lastLoginAt": "2026-11-26T09:35:00.000Z",
      "createdAt": "2026-11-26T09:30:00.000Z",
      "updatedAt": "2026-11-26T09:35:00.000Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### 3.3 Refresh Access Token (Rotating Refresh)
- **Endpoint:** `POST /api/v1/auth/refresh`
- **Auth:** `HttpOnly` Cookie `js_refresh_token` + CSRF Protection (`Origin` / `Referer` allowlist + `X-Requested-With: XMLHttpRequest` or `Content-Type: application/json`) + Rate-limited (`30 req / 15m`)
- **Cookie Set:** Rotated `js_refresh_token`
- **Headers Set:** `Cache-Control: no-store`, `Pragma: no-cache` (applied to all `/api/v1/auth/*` responses)

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Session refreshed successfully.",
  "data": {
    "user": { ... },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### 3.4 Logout (Current Device)
- **Endpoint:** `POST /api/v1/auth/logout`
- **Auth:** `HttpOnly` Cookie `js_refresh_token` + CSRF Protection (`Origin` / `Referer` + `X-Requested-With: XMLHttpRequest` or `Content-Type: application/json`)
- **Cookie Cleared:** `js_refresh_token`

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Logged out successfully.",
  "data": null
}
```

---

### 3.5 Logout All Devices
- **Endpoint:** `POST /api/v1/auth/logout-all`
- **Auth:** `Bearer <accessToken>` + CSRF Protection (`Origin` / `Referer` + `X-Requested-With: XMLHttpRequest` or `Content-Type: application/json`)
- **Action:** Revokes all active sessions for user, increments `tokenVersion`, clears cookie.

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "All active sessions have been revoked.",
  "data": null
}
```

---

### 3.6 Get Authenticated User Profile
- **Endpoint:** `GET /api/v1/auth/me`
- **Auth:** `Bearer <accessToken>`

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Authenticated profile retrieved.",
  "data": {
    "user": {
      "id": "6745a1b2c3d4e5f600000001",
      "fullName": "Jane Doe",
      "email": "jane@example.com",
      "role": "job_seeker",
      "accountStatus": "active",
      "recruiterStatus": null,
      "lastLoginAt": "2026-11-26T09:35:00.000Z",
      "createdAt": "2026-11-26T09:30:00.000Z",
      "updatedAt": "2026-11-26T09:35:00.000Z"
    }
  }
}
```
