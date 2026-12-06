# Security Architecture — CodeSentinel

## Key Controls
- **Row Level Security (RLS)**: Enabled on all 35 tables. Hidden test cases (`test_cases.is_hidden = true`), reference solutions, audit logs, and recording metadata are strictly blocked from student queries.
- **Role-Based Access Control (RBAC)**: Four roles (`SUPER_ADMIN`, `EXAMINER`, `PROCTOR`, `STUDENT`) enforced on every API route (`requireApiRole`) and database policy.
- **Tenant Isolation**: Every query and mutation scopes by `organization_id`.
- **Authoritative Server Time**: All exam opening times, individual deadlines, and 10-second security warning deadlines are computed and enforced on the server.
- **Code Execution Isolation**: Student code is never executed via `eval`, `child_process`, or the Vercel runtime. All untrusted code runs in Judge0 CE with network disabled and strict resource limits.
- **XSS & Header Hardening**: `next.config.ts` enforces CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS, and `Cache-Control: no-store` on `/api/*`. Question HTML is sanitized via `sanitize-html`.
- **Private Media**: LiveKit tokens are minted server-side; student tokens cannot subscribe to other students. Recordings are stored in private S3 buckets and accessed only via short-lived presigned URLs with full audit logging.
- **Webhook Verification**: LiveKit webhooks are verified via `WebhookReceiver` and deduplicated idempotently.
