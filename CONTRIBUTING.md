# Contributing to CodeSentinel

1. Follow strict TypeScript (`npm run typecheck`) and ESLint (`npm run lint`) rules.
2. Keep Server Components as the default; only add `"use client"` when browser APIs or interactivity are required.
3. Never expose server secrets with `NEXT_PUBLIC_` or bypass RLS in student-facing endpoints.
4. Add Vitest unit tests for any domain logic changes and run `npm test` before opening a PR.
