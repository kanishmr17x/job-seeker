# JOB SEEKER

**JOB SEEKER** is a modular, full-stack Internship and Job Portal built as a three-service monorepo.

> **Current Phase:** Step 2 — Architecture & Project Foundation Initialization.  
> Business modules (authentication, dashboards, job postings, applications, AI resume matching, and notifications) will be implemented incrementally in subsequent phases.

---

## Architecture Overview

| Service | Path | Stack | Default Local Port |
| --- | --- | --- | --- |
| **Frontend** | `apps/frontend` | React, Vite, TypeScript, Tailwind CSS, React Router, Axios | `5173` |
| **Backend API** | `apps/backend` | Node.js, Express.js, TypeScript, MongoDB, Mongoose, Zod | `5000` |
| **AI Service** | `services/ai-service` | Python 3.13, FastAPI, Pydantic, Uvicorn | `8000` |

- **Monorepo Management:** npm workspaces (`apps/frontend`, `apps/backend`)
- **AI Isolation:** Independent Python 3.13 virtual environment (`services/ai-service/.venv`)
- **Database Hosting:** MongoDB Atlas (optional during initial local setup)

---

## Project Structure

```text
Job Seeker/
├── apps/
│   ├── frontend/          # React + Vite + TypeScript client
│   └── backend/           # Express + TypeScript REST API (/api/v1)
├── services/
│   └── ai-service/        # Python 3.13 + FastAPI AI microservice
├── docs/                  # Architecture, SRS, DB schema, API, and dev guides
├── .github/workflows/     # CI/CD workflows (placeholder)
├── .env.example           # Root environment template
├── .gitignore
└── package.json           # Root npm workspaces & scripts
```

---

## Quick Start

### 1. Install Node.js Workspace Dependencies

```bash
npm install
```

### 2. Set Up AI Service Virtual Environment (Python 3.13)

```powershell
cd services/ai-service
& "C:\Users\kanis\AppData\Local\Programs\Python\Python313\python.exe" -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 3. Run Development Servers

Frontend and Backend together (from root):

```bash
npm run dev
```

Or individually:

```bash
npm run dev:frontend
npm run dev:backend
```

AI Service (from `services/ai-service` with `.venv` active):

```bash
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 4. Health-Check Endpoints

- **Backend:** `GET http://localhost:5000/api/v1/health`
- **AI Service:** `GET http://localhost:8000/health`
- **AI Swagger Docs:** `http://localhost:8000/docs`

---

## Documentation

- [Software Requirements Specification](docs/SRS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Database Schema & Atlas Guide](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Development Guide](docs/DEVELOPMENT_GUIDE.md)
