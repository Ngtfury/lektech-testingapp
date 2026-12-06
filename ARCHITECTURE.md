# Architecture — CodeSentinel

CodeSentinel separates responsibilities across five independent layers:

1. **Application Layer (Next.js App Router on Vercel)**:
   - Server Components by default; Client Components only for interactive workspaces (Monaco Editor, Proctoring Engine, Live Control Room, Charts).
   - `src/proxy.ts` (Next.js 16 Proxy) refreshes SSR sessions and enforces optimistic route guards.
   - All business logic, deadline validation, grading, and token minting execute in server API routes.
2. **Persistence & Realtime Layer (Supabase PostgreSQL)**:
   - 35 normalized tables with UUID primary keys, foreign keys, and Row Level Security (`0002_rls_policies.sql`).
   - Transactional PL/pgSQL functions (`start_exam_attempt`, `finalize_exam_attempt`, `acquire_background_jobs`) with `FOR UPDATE` row locking.
3. **Code Execution Layer (`src/lib/providers/execution/`)**:
   - Abstracted behind `ExecutionProvider`.
   - Production uses Judge0 CE (`judge0.ts`) with disabled network, CPU/wall/memory/process limits, and dynamic language ID discovery.
4. **Real-Time Media & Recording Layer (`src/lib/providers/media/`)**:
   - Abstracted behind `MediaProvider`.
   - Production uses LiveKit (`livekit.ts`) with one isolated room per attempt (`attempt-{attemptId}`), strict publish-only student tokens, short-lived subscribe-only proctor tokens, and LiveKit Egress writing HLS segments directly to private S3.
5. **Private Object Storage Layer (`src/lib/providers/storage/`)**:
   - Abstracted behind `StorageProvider` (`s3.ts`) using AWS SDK v3 presigned URLs for authenticated playback and download.
6. **Background Processing (`worker/index.ts` + `/api/jobs/process`)**:
   - Durable `background_jobs` table with distributed leases (`FOR UPDATE SKIP LOCKED`) for deadline reconciliation, expired security-warning finalization, and retention-based deletion.
