# Development Guide — JOB SEEKER

## 1. Prerequisites

- **Node.js:** v20+ (verified on v24.16.0) & **npm** v10+
- **Python:** 3.13 (for `services/ai-service`)
- **Git:** v2.40+

---

## 2. Environment Configuration

Inspect the root template [.env.example](../.env.example).  
Create per-service `.env` files (all `.env` files are ignored by `.gitignore`):

1. **Backend (`apps/backend/.env`)**:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=
   JWT_SECRET=
   JWT_ACCESS_EXPIRES_IN=15m
   REFRESH_TOKEN_TTL_DAYS=7
   REFRESH_TOKEN_FAMILY_MAX_DAYS=30
   REFRESH_TOKEN_PEPPER=
   BCRYPT_SALT_ROUNDS=12
   FRONTEND_URL=http://localhost:5173
   CORS_ORIGINS=http://localhost:5173
   COOKIE_SAME_SITE=lax
   COOKIE_SECURE=false
   TRUST_PROXY=false
   AI_SERVICE_URL=http://localhost:8000

   # Required only when running npm --workspace=apps/backend run seed:admin
   ADMIN_EMAIL=
   ADMIN_PASSWORD=
   ADMIN_FULL_NAME=

   # Optional: used only when running npm --workspace=apps/backend run seed:dev (refuses NODE_ENV=production)
   DEV_STUDENT_EMAIL=
   DEV_STUDENT_FULL_NAME=
   DEV_RECRUITER_EMAIL=
   DEV_RECRUITER_FULL_NAME=
   DEV_RECRUITER_COMPANY=
   DEV_RECRUITER_STATUS=approved
   DEV_SEED_PASSWORD=
   ```
2. **Frontend (`apps/frontend/.env`)**:
   ```env
   VITE_API_BASE_URL=http://localhost:5000/api/v1
   ```
3. **AI Service (`services/ai-service/.env`)**:
   ```env
   PORT=8000
   ENVIRONMENT=development
   ```

*Note: The backend starts safely with default development configurations even if `MONGODB_URI` is omitted initially. Database-dependent endpoints return `503 DATABASE_UNAVAILABLE`.*

---

## 3. Installation

### Frontend & Backend (npm workspaces)

Run from the repository root (`E:\project\Job Seeker`):

```bash
npm install
```

### AI Service (Python 3.13 Virtual Environment)

Run from `services/ai-service`:

```powershell
& "C:\Users\kanis\AppData\Local\Programs\Python\Python313\python.exe" -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

---

## 4. Development & Testing Commands

### Root Workspace Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Run Frontend (`5173`) and Backend (`5000`) concurrently |
| `npm run dev:frontend` | Run only the React + Vite dev server (`5173`) |
| `npm run dev:backend` | Run only the Express + TypeScript watch server (`5000`) |
| `npm test` | Execute backend and frontend test suites with Vitest |
| `npm run build` | Compile Backend (`tsc`) and build Frontend (`tsc -b && vite build`) |
| `npm run typecheck` | Run TypeScript type-checking across both workspaces |
| `npm run lint` | Run ESLint on Frontend |

### Backend Specific Commands

From `apps/backend`:

```bash
# Run unit & integration tests
npm run test

# Provision initial administrator account (requires MONGODB_URI)
npm run seed:admin

# Provision student, recruiter, and admin accounts for local development (refuses production)
npm run seed:dev
```

### AI Service Commands

From `services/ai-service` (with `.venv` activated):

```powershell
# Start development server on port 8000
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Run tests
pytest
```

---

## 5. Verification Checklist

- **Backend Tests:** `npm test` (Runs 25 automated unit & integration tests against in-memory MongoDB)
- **Frontend Dev:** Visit `http://localhost:5173`
- **Backend Health:** `GET http://localhost:5000/api/v1/health`
- **AI Service Health:** `GET http://localhost:8000/health`
- **AI OpenAPI Docs:** `http://localhost:8000/docs`
