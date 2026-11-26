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
   FRONTEND_URL=http://localhost:5173
   AI_SERVICE_URL=http://localhost:8000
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

All three services also provide safe local development defaults if `.env` files are omitted initially.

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

## 4. Development Commands

### Root Workspace Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Run Frontend (`5173`) and Backend (`5000`) concurrently |
| `npm run dev:frontend` | Run only the React + Vite dev server (`5173`) |
| `npm run dev:backend` | Run only the Express + TypeScript watch server (`5000`) |
| `npm run build` | Compile Backend (`tsc`) and build Frontend (`tsc -b && vite build`) |
| `npm run typecheck` | Run TypeScript type-checking across both workspaces |
| `npm run lint` | Run ESLint on Frontend |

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

- **Frontend:** Visit `http://localhost:5173`
- **Backend Health:** `GET http://localhost:5000/api/v1/health`
- **AI Service Health:** `GET http://localhost:8000/health`
- **AI OpenAPI Docs:** `http://localhost:8000/docs`
