# Database Schema & MongoDB Atlas Guide — JOB SEEKER

**Phase 1 Status:** Core identity collections (`users` and `sessions`) implemented and verified.

---

## 1. Database Connection & Availability Lifecycle

The backend manages MongoDB connections via `apps/backend/src/config/database.ts` using `MONGODB_URI`:

- **Graceful Unconfigured Startup:** When `MONGODB_URI` is unset or empty, the backend starts normally in local development mode. Unauthenticated endpoints (`/api/v1/health`) report:
  ```json
  {
    "status": "ok",
    "service": "job-seeker-backend",
    "version": "v1",
    "environment": "development",
    "database": {
      "configured": false,
      "status": "not_configured"
    }
  }
  ```
- **Connection Failure / Disconnection Protection:** Mongoose command buffering is explicitly disabled (`mongoose.set('bufferCommands', false)`). Database-dependent endpoints are protected by `requireDatabase` middleware, immediately returning `503 Service Unavailable` with `DATABASE_UNAVAILABLE` rather than hanging on request timeouts.
- **Connection States:** Reports live connection states (`connected`, `connecting`, `disconnected`, `disconnecting`, `error`).

---

## 2. Implemented Collections (Phase 1)

### 2.1 `users` Collection (`User` Model: `apps/backend/src/models/User.ts`)
Stores account credentials, identity, roles, account status, recruiter review status, and token versioning.

| Field | Type | Required | Default | Description / Constraints |
|---|---|---|---|---|
| `_id` | `ObjectId` | Yes | Auto | MongoDB primary key. Exposed as `id` in JSON transforms. |
| `fullName` | `String` | Yes | — | Trimmed, 2..100 characters. |
| `email` | `String` | Yes | — | Unique, trimmed, lowercased, max 254 characters. |
| `passwordHash` | `String` | Yes | — | Bcrypt hash. `select: false` (never returned in queries or JSON). |
| `role` | `String` | Yes | `'job_seeker'` | Enum: `['job_seeker', 'recruiter', 'admin']`. |
| `accountStatus` | `String` | Yes | `'active'` | Enum: `['active', 'suspended', 'disabled']`. |
| `recruiterStatus` | `String \| null` | Conditional | `null` | Enum: `['pending', 'approved', 'rejected', null]`. Defaults to `'pending'` for recruiters, `null` for seekers/admins. |
| `recruiterProfile` | `Subdocument` | No | `undefined` | Present for recruiters: `companyName` (required), `companyWebsite`, `designation`. |
| `recruiterApproval` | `Subdocument` | No | `undefined` | Audit record: `reviewedBy` (ref User), `reviewedAt`, `rejectionReason`. |
| `tokenVersion` | `Number` | Yes | `0` | Incremented on `logout-all`, suspension, or password changes to immediately invalidate active JWTs. |
| `lastLoginAt` | `Date \| null` | No | `null` | Updated upon successful password authentication. |
| `createdAt` | `Date` | Auto | Auto | Mongoose timestamp. |
| `updatedAt` | `Date` | Auto | Auto | Mongoose timestamp. |

**Indexes:**
- `{ email: 1 }` (`unique: true`) — O(1) email lookups and duplicate prevention.
- `{ role: 1, recruiterStatus: 1, createdAt: -1 }` — High-efficiency filtering for admin recruiter moderation queue.
- `{ accountStatus: 1 }` — Account status lookups.

**Serialization Safety (`toJSON` transform):**
- Automatically strips `passwordHash`, `tokenVersion`, `_id`, and `__v`, mapping `_id` to `id`.

---

### 2.2 `sessions` Collection (`Session` Model: `apps/backend/src/models/Session.ts`)
Tracks active, rotated, and revoked refresh token sessions, supports single-flight rotation, and enforces token family reuse detection.

| Field | Type | Required | Default | Description / Constraints |
|---|---|---|---|---|
| `_id` | `ObjectId` | Yes | Auto | Primary key, encoded into JWT access token as `sid`. |
| `userId` | `ObjectId` | Yes | — | Reference to `users._id`. |
| `familyId` | `String` | Yes | — | UUID v4 grouping rotated tokens originating from a single login session. |
| `parentSessionId` | `ObjectId \| null` | No | `null` | References the previous session in rotation lineage. |
| `tokenHash` | `String` | Yes | — | 64-char hex SHA-256 / HMAC-SHA256 digest of opaque refresh token. |
| `status` | `String` | Yes | `'active'` | Enum: `['active', 'rotated', 'revoked']`. |
| `usedAt` | `Date \| null` | No | `null` | Timestamp when rotated. |
| `revokedAt` | `Date \| null` | No | `null` | Timestamp when revoked. |
| `revokedReason` | `String \| null` | No | `null` | Enum: `['logout', 'logout_all', 'reuse_detected', 'admin_action', 'account_suspended', 'password_changed', null]`. |
| `userAgent` | `String` | No | `''` | Normalized client User-Agent string (max 512 chars). |
| `ipAddress` | `String` | No | `''` | Client IP address (max 64 chars). |
| `familyCreatedAt` | `Date` | Yes | — | Fixed creation timestamp of initial session, enforcing 30-day absolute family lifetime cap. |
| `expiresAt` | `Date` | Yes | — | Expiration timestamp. Governs MongoDB TTL index. |
| `createdAt` | `Date` | Auto | Auto | Mongoose timestamp. |
| `updatedAt` | `Date` | Auto | Auto | Mongoose timestamp. |

**Indexes:**
- `{ tokenHash: 1 }` (`unique: true`) — O(1) token validation by hash.
- `{ userId: 1, status: 1 }` — Fast lookup for active user sessions during `logout-all` or account suspension.
- `{ familyId: 1, status: 1 }` — Fast family revocation upon reuse detection (`SESSION_COMPROMISED`).
- `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) — MongoDB TTL index for automatic physical cleanup of expired sessions.

---

## 3. Planned Domain Collections (Future Phases)

- `candidate_profiles`: Resumes, skills, portfolio links, education, work experience (Phase 2).
- `recruiter_profiles`: Company metadata, size, branding, verification documents (Phase 2).
- `opportunities`: Unified full-time job and internship postings, compensation, and requirements (Phase 3).
- `applications`: Candidate submissions, frozen resume snapshots, and recruitment stages (Phase 4).

---

## 4. MongoDB Atlas Configuration

1. Create a cluster on MongoDB Atlas.
2. In **Database Access**, create a user with read/write access to `job_seeker`.
3. In **Network Access**, whitelist your IP.
4. Copy the SRV connection URI and add to `apps/backend/.env`:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/job_seeker?retryWrites=true&w=majority
   ```
5. **Never commit `apps/backend/.env` or paste real credentials into source code.**
