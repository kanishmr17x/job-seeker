# Database Schema & MongoDB Atlas Guide — JOB SEEKER

## 1. Current Database Status

During **Step 2 (Initialization)**, no domain collections or Mongoose models have been created yet.  
The backend connects via `apps/backend/src/config/database.ts` using `MONGODB_URI`.

- When `MONGODB_URI` is unset or empty, the backend starts normally in local development mode and reports:
  ```json
  {
    "configured": false,
    "status": "not_configured"
  }
  ```
- When `MONGODB_URI` is provided, Mongoose attempts a connection and reports the live connection state (`connected`, `connecting`, `disconnected`, `disconnecting`, or `error`).

---

## 2. MongoDB Atlas Configuration (Without Storing Secrets in Git)

When you are ready to connect a MongoDB Atlas cluster:

1. Create a free M0 or dedicated cluster in **MongoDB Atlas**.
2. Under **Database Access**, create a database user with least-privilege read/write access to the `job_seeker` database.
3. Under **Network Access**, allow your local development IP address (or trusted deployment IP range).
4. Copy the SRV connection string from Atlas (`mongodb+srv://<username>:<password>@<cluster-host>/job_seeker?retryWrites=true&w=majority`).
5. Place it in your **local ignored** `apps/backend/.env` file:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/job_seeker?retryWrites=true&w=majority
   ```
6. **Never** commit `apps/backend/.env` or paste real credentials into `.env.example`, documentation, or source files.

---

## 3. Planned Domain Collections (Future Phases)

The following collections are planned for subsequent development milestones and are **not** implemented in Step 2:

- `users`: Account credentials, role (`job_seeker`, `recruiter`, `admin`), verification state.
- `profiles`: Candidate resumes, skills, education, experience, and recruiter company metadata.
- `jobs`: Internship and full-time job postings, requirements, compensation, and status.
- `applications`: Candidate submissions, resume snapshot references, and pipeline stage history.
