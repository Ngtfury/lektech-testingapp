# LekTech Internships

**Secure assessments. Confident results.**

LekTech Internships is a production-oriented online coding examination and remote proctoring platform built with Next.js (App Router), TypeScript, Tailwind CSS, Supabase (PostgreSQL, Auth, Realtime, Storage), Monaco Editor, and open-source Judge0 CE.

---

## Setup & Operations Guide

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and populate all required secrets. For local evaluation without external services, set `DEMO_MODE=true` (never use `DEMO_MODE=true` in production).

### 3. Configure Supabase & Apply Database Migrations
1. Create a Supabase project and obtain `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. Apply the SQL migrations in `supabase/migrations/` in order:
   - `0001_initial_schema.sql`
   - `0002_rls_policies.sql`
   - `0003_functions_and_state_machine.sql`
3. Seed the initial organization and platform settings using `supabase/seed.sql`.

### 4. Create the First Super Administrator
Create a user in Supabase Auth, then insert their profile into `profiles` and grant `SUPER_ADMIN` in `organization_memberships`. Enable MFA on all administrator accounts.

### 5. Configure Judge0 CE
Deploy a hardened Judge0 CE instance (with network access disabled for student code, cgroups memory/CPU limits, and auth token) or use a trusted managed provider. Set `JUDGE0_API_URL`, `JUDGE0_API_KEY`, and `JUDGE0_WEBHOOK_SECRET`.

### 6. Configure LiveKit
Create a LiveKit Cloud project or self-hosted LiveKit server. Set `NEXT_PUBLIC_LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`. Configure LiveKit webhooks to point to `https://<your-domain>/api/webhooks/livekit`.

### 7. Configure Private S3-Compatible Object Storage
Create a private bucket (AWS S3, Cloudflare R2, or MinIO) with public access blocked. Set `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`.

### 8. Enable Server-Side Recording
LiveKit Egress writes HLS segments directly to your private S3 bucket under `organizations/{orgId}/exams/{examId}/attempts/{attemptId}/recordings/{recordingId}/`. Never proxy video streams through Vercel functions.

### 9. Configure Background Jobs
Vercel Cron (`vercel.json`) triggers `/api/jobs/process` every minute. For sub-minute deadline/warning reconciliation during live exams, run the Dockerized worker (`worker/index.ts`) via `docker compose up -d worker`.

### 10. Run the Development Server
```bash
npm run dev
```

### 11. Run Automated Tests
```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
```

### 12. Deploy to Vercel
Connect your repository to Vercel, configure all production environment variables (with `DEMO_MODE=false`), and deploy.

### 13. Verify Production Integrations
Hit `GET /api/health` to confirm Supabase, Judge0, LiveKit, and S3 connectivity.

### 14. Conduct a Small Pilot Examination
Run a 5–10 student pilot exam to verify camera permissions, LiveKit Egress S3 writes, Judge0 latency, and 10-second screen-switch warning enforcement.

### 15. Scale to Larger Examinations (100–500+ Concurrent Students)
- Scale Judge0 workers horizontally (at least 1 worker core per 10–15 concurrent submissions).
- Use Supabase Pro/Team connection pooling (PgBouncer) and selective Realtime subscriptions.
- Use LiveKit Cloud or multi-node LiveKit + Egress cluster.
- Note: Free tiers of Vercel, Supabase, or Judge0 cannot support 100–500 simultaneous proctored students without load testing and capacity upgrades.

---

## Troubleshooting

- **Camera permissions**: Ensure the site is served over HTTPS (`localhost` is exempt). Check browser site settings and `Permissions-Policy` header (`camera=(self)`).
- **Failed recordings**: Verify LiveKit Egress has write access to the private S3 bucket and `S3_ENDPOINT`/`S3_REGION` match. Missing intervals are displayed honestly in the Playback UI.
- **Expired media tokens**: Student tokens default to 1 hour; proctor viewing tokens expire after 15 minutes and are refreshed on demand.
- **Compilation/Execution failures**: Verify `JUDGE0_API_URL` is reachable from Vercel and languages are discovered via `/languages`.
- **Authentication & RLS**: Ensure `SUPABASE_SERVICE_ROLE_KEY` is only used server-side and never prefixed with `NEXT_PUBLIC_`.
- **Serverless limitations**: Never rely on `setTimeout` or in-memory state in Vercel functions; all deadlines are persisted in PostgreSQL and reconciled via `/api/jobs/process` and the external worker.
