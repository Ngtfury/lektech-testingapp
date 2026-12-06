# Testing Guide — CodeSentinel

## Automated Test Suites
1. **Type Checking**: `npm run typecheck` (`tsc --noEmit`)
2. **Linting**: `npm run lint` (`eslint`)
3. **Unit & Security Tests**: `npm test` (`vitest run`)
   - `tests/unit/attempt-state-machine.test.ts`
   - `tests/unit/grading.test.ts`
   - `tests/unit/security-and-providers.test.ts`
4. **End-to-End Tests**: `npm run test:e2e` (`playwright test`)
   - `tests/e2e/codesentinel.spec.ts`

## Provider Integration Tests
Unit and E2E tests use `MockExecutionProvider`, `MockMediaProvider`, and `MockStorageProvider` for deterministic verification. Real-provider integration tests require live `SUPABASE_*`, `JUDGE0_API_URL`, `LIVEKIT_*`, and `S3_*` credentials.
