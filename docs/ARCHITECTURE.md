# System Architecture — JOB SEEKER

## 1. Architectural Pattern

JOB SEEKER uses a **modular monorepo** hosting three decoupled applications:

1. **Frontend (`apps/frontend`)** — Single-Page Application (SPA) built with React, Vite, TypeScript, and Tailwind CSS.
2. **Backend API (`apps/backend`)** — RESTful API gateway and core domain server built with Node.js, Express.js, TypeScript, Mongoose, and Zod.
3. **AI Service (`services/ai-service`)** — Independent Python 3.13 FastAPI microservice for future NLP/ML workloads.

```text
+-----------------------+        HTTP/JSON         +------------------------+
|   Frontend (React)    |  --------------------->  |   Backend (Express)    |
|   localhost:5173      |   /api/v1/*              |   localhost:5000       |
+-----------------------+                          +-----------+------------+
                                                               |
                                       +-----------------------+-----------------------+
                                       | Mongoose ODM                                  | HTTP/JSON (internal)
                                       v                                               v
                           +-----------------------+                       +-----------------------+
                           |    MongoDB Atlas      |                       |  AI Service (FastAPI) |
                           |  (Document Storage)   |                       |  localhost:8000       |
                           +-----------------------+                       +-----------------------+
```

## 2. Service Responsibilities

### Frontend (`apps/frontend`)
- Renders user interfaces and client-side routes via React Router.
- Communicates exclusively with the Backend API (`/api/v1`) through a centralized Axios client (`src/services/apiClient.ts`).
- Never connects directly to MongoDB or stores backend secrets.

### Backend (`apps/backend`)
- Owns authentication, authorization, business rules, persistence, and input validation.
- Validates incoming request payloads, query params, and route params using Zod (`src/middleware/validateRequest.ts`).
- Manages MongoDB connections via Mongoose (`src/config/database.ts`).
- Acts as the coordinator/caller to `services/ai-service` when AI capabilities are introduced.

### AI Service (`services/ai-service`)
- Runs independently in its own Python 3.13 virtual environment.
- Exposes typed FastAPI endpoints backed by Pydantic schemas.
- Reserved for future compute-intensive AI workflows (resume parsing, embeddings, ranking) without blocking the Node.js event loop.

## 3. Technology Choices

| Layer | Technology | Rationale |
| --- | --- | --- |
| Frontend UI | React + Vite + TypeScript + Tailwind CSS | Fast HMR, strict type safety, utility-first styling |
| Routing & HTTP | React Router + Axios | Standard declarative routing and interceptable HTTP client |
| Backend API | Node.js + Express + TypeScript | Lightweight, predictable REST architecture with shared TS tooling |
| Validation | Zod | Runtime schema validation paired with TypeScript type inference |
| Database | MongoDB + Mongoose | Flexible document modeling for profiles, jobs, and applications |
| AI Runtime | Python 3.13 + FastAPI + Pydantic + Uvicorn | Native Python AI ecosystem with async ASGI performance and OpenAPI docs |
