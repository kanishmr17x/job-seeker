# API Documentation — JOB SEEKER

## 1. Base URLs & Versioning

- **Backend API Base URL:** `http://localhost:5000/api/v1`
- **AI Service Base URL:** `http://localhost:8000`
- **AI Interactive Docs:** `http://localhost:8000/docs` (Swagger UI) and `http://localhost:8000/redoc`

All Backend endpoints are prefixed with `/api/v1` to allow backward-compatible API evolution.

---

## 2. Standard Error Format (Backend)

Validation and operational errors return structured JSON:

```json
{
  "status": "error",
  "message": "Validation failed",
  "errors": {
    "fieldName": ["Error detail"]
  }
}
```

---

## 3. Health-Check Endpoints

### Backend Health Check

- **Endpoint:** `GET /api/v1/health`
- **Description:** Reports backend operational status, API version, live database configuration/connection state, and current ISO-8601 timestamp.

**Example Response (`200 OK`, Database Not Configured):**

```json
{
  "status": "ok",
  "service": "job-seeker-backend",
  "version": "v1",
  "environment": "development",
  "database": {
    "configured": false,
    "status": "not_configured"
  },
  "timestamp": "2026-11-26T04:30:00.000Z"
}
```

### AI Service Health Check

- **Endpoint:** `GET /health`
- **Description:** Reports FastAPI AI service status, semantic version, runtime environment, and current UTC timestamp.

**Example Response (`200 OK`):**

```json
{
  "status": "ok",
  "service": "job-seeker-ai-service",
  "version": "0.1.0",
  "environment": "development",
  "timestamp": "2026-11-26T04:30:00.000000Z"
}
```
