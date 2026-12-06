# Deployment, Testing & Database Reference

## Deployment (`DEPLOYMENT.md` summary)
1. Push repository to GitHub/GitLab and import into Vercel.
2. Configure all variables from `.env.example` in Vercel Project Settings (`DEMO_MODE=false`).
3. Deploy the external background worker (`worker/Dockerfile`) on a container host (Fly.io, Railway, ECS, or VPS) pointing to `NEXT_PUBLIC_APP_URL` with `JOB_WORKER_SECRET`.
4. Verify `/api/health` returns `200 OK` with all integrations healthy.

## Testing (`TESTING.md` summary)
- **Unit & Security Tests (Vitest)**: `npm test` — covers attempt state machine, deadlines, 10s warning expiration, weighted grading, rate limiting, XSS sanitization, and mock provider contracts.
- **End-to-End Tests (Playwright)**: `npm run test:e2e` — verifies login, student lobby, system check, Monaco workspace, Run/Submit, exam finalization, admin recordings 3-minute timeline, and audit logs.
- **Load Testing Plan**: Use k6 or Artillery against `/api/student/attempts/[id]/heartbeat`, `/autosave`, and `/submit` with 100–500 virtual users to size Judge0 workers and Supabase connection pools before a live exam.
