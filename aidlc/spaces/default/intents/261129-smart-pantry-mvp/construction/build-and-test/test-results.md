# Test Results — Smart Pantry (poc)

- **Latest run (after loop-back 1):** 2026-11-30 at the workspace root, on Windows 11, Node 24.6.0 and npm 11.7.0.
- **No real services.** No cloud credentials were available, and no `.env` is present.
- **First run:** 2026-11-29. Its results are kept under "First run" below.

## Build status

| Command | Exit | Result |
|---|---|---|
| `npx tsc -p tsconfig.json --noEmit` | 0 | no errors |
| `npx vite build` | 0 | `dist/` written; PWA `generateSW`, 7 precache entries (296.36 KiB), `dist/sw.js` |

## Unit test commands

The commands come from `construction/code-generation/unit-test-instructions.md`. This is a zero-Unit build, and every per-layer and Step 15 command is a subset of the full command, so the full command ran once.

| Command | Exit | Files | Tests |
|---|---|---|---|
| `npx vitest run tests/` | 0 | 19 passed, 1 skipped | **95 passed, 0 failed, 5 skipped** (100 total); with `TEST_DATABASE_URL` set: **100 passed** |

- **Skipped:** `tests/server/repositories.pg.test.ts`, 3 tests. They run only when `TEST_DATABASE_URL` is set.
- **Where the tests ran:**
  - `tests/shared/**` and `tests/server/**` ran in Node.
  - `tests/web/**` ran in the jsdom DOM emulator, not in a real browser.

## Failure details

No test failed and no command failed.

## Coverage report

No coverage floor applies (poc scope, Minimal strategy), and no coverage tool is installed. Coverage was not measured.

## Requirement-level test check (Testing Contract: "one verifiable test per requirement")

| Status | Requirement IDs |
|---|---|
| A test exercises it | FR1.1, FR1.2 (sample inventory only, see note), FR1.3, FR2.1–FR2.6, FR3.1–FR3.6, FR4.1, FR4.2, FR5.1–FR5.6, FR6.1–FR6.4, FR7.1, FR7.2, FR8.1, FR8.2, FR9.1, FR9.2, NFR1, NFR4, NFR5, NFR7, NFR8, NFR10, NFR11 |
| Checked by code review only, not by a test | NFR6 (the web app reaches data only through `/api`), NFR9 (deterministic core) |
| Needs a deployed site or a real browser | NFR2 (installable PWA in Chrome, Safari and Firefox), NFR3 (p95 under 2 s at the API) |

Gaps the person accepted as risk at Code Generation's approval:
- **R-07:** FR1.2's account creation inside `scripts/seed.ts main()` is not tested. This covers the count, one household per account, and skipping accounts on a re-run.
- **R-08:** FR8.1's app-menu link to the privacy page is not tested.
- **R-09:** FR7.1 is tested at the service level, but the plans page's price text is not.

## Component happy-path check (Testing Contract: "at least one happy-path unit test per component")

| Component | Happy-path test |
|---|---|
| shared domain and schemas | yes |
| in-memory repositories | yes |
| Postgres repositories | written, skipped (needs `TEST_DATABASE_URL`) |
| services: inventory, receipts, meals, shopping, plans, account, report, sample-items | yes |
| services: events, ai-usage | yes, indirectly through the other service tests |
| HTTP app and router | yes |
| `anthropic-ai.ts` adapter | yes, with a fake SDK client (`tests/server/anthropic-ai.test.ts`) |
| Supabase auth and storage adapters | no: these are real-service adapters and need credentials |
| web pages: Login, Inventory, Plans, UseSoon, Receipt, Meals, Shopping, Account, Privacy | yes (jsdom) |
| ReceiptReview component | yes |

## Failure handling, second run (2026-11-30)

The build passed, and so did every test. TC-TEST-PER-REQ and TC-HAPPY-PER-COMPONENT are now `Met`.

The run still fails on one target: **REQ-NFR3-P95 is `Unverified`.**

- **Rung 1:** not applicable. Measuring p95 latency needs a deployed API with real data, which this stage cannot set up.
- **Rung 2:** no identifiable fix exists in any swappable dimension (library or version, container image, instance type, algorithm, flag). The gap is a missing environment, not a defect in the generated code. It closes only when the founder deploys to Netlify with the Supabase EU project, seeds data, and measures p95 at the API. No stage in this plan owns that check: performance-validation and deployment are skipped in the poc scope.
- **Rung 3:** not taken. Construction autonomy is not set to automatic, and there is no fix to loop back with.
- **Rung 4:** halt and ask the person, using the no-fix variant. Loop-backs used: 1 of 3.

**Decision (2026-11-30): the person chose "Accept failure".** REQ-NFR3-P95 stays `Unverified` and is recorded as a known gap. The founder measures it after deploying, using the method in `build-and-test-summary.md`.

REQ-NFR2-PWA is `Unverified` only because no real browser ran it. That is said at the approval gate and is not treated as a failure.

## Loop-Back Log

### Loop-back 1 — 2026-11-30T05:20:09Z

- **Diagnosis:** TC-TEST-PER-REQ and TC-HAPPY-PER-COMPONENT were `Not Met`.
  - FR1.2, FR5.5, FR7.1 and FR8.1 had no test of their own.
  - The `anthropic-ai.ts` adapter, the sample-items service and 6 web pages (UseSoon, Receipt, Meals, Shopping, Account, Privacy) had no happy-path test.
- **Root-cause stage:** code-generation. Its plan's test steps did not map every requirement and component.
- **Planned fix:** in Code Generation, add a plan step for these tests and write about 10–12 of them:
  - seed sample inventory (FR1.2)
  - "I'm cooking this" records `recipe_suggestion_used` (FR5.5)
  - plan catalogue and prices (FR7.1)
  - privacy notice content (FR8.1)
  - `anthropic-ai.ts` with a mocked SDK client
  - one render test per untested page

  The application code stays unchanged. The person chose "Retry with fix".
- **Estimated impact:** effort 20–30 minutes of agent work. No financial cost, because nothing calls the cloud or the Claude API. Low risk, because only test files are added. REQ-NFR3-P95 stays `Unverified`, because it needs a deployed site.
- **Outcome:** plan Step 15 added 20 tests, which all pass. No application code changed. The fresh review was READY with 4 minor points, R-07 to R-10, accepted as risk.

## First run (2026-11-29), kept for the record

| Item | Result |
|---|---|
| `npx vitest run tests/` | 49 passed, 3 skipped, 0 failed |
| TC-TEST-PER-REQ | Not Met: FR1.2, FR5.5, FR7.1 and FR8.1 had no test |
| TC-HAPPY-PER-COMPONENT | Not Met: the AI adapter, sample-items and 6 pages had no test |
| Ladder | Rung 4 halt and ask; the person chose "Retry with fix", which became loop-back 1 |

## Not executed here

- **Postgres repository suite:** `TEST_DATABASE_URL` is not set.
- **Real adapters, end to end:** Supabase Auth, Supabase Storage and the live Anthropic Claude calls need the founder's accounts.
- **Netlify background and scheduled functions:** they need a deployed site.
- **NFR3 p95 measurement:** it needs a deployed API with real data.
- **NFR2 installability in real browsers:** no real browser engine was run.

## Re-run after the R-01 and R-02 fixes (2026-11-30)

- **What prompted it.** The person asked for review findings R-01 and R-02 to be fixed. Code Generation added plan Steps 16 and 17, and the fresh review was READY.
- **Results:**

  | Check | Result |
  |---|---|
  | `npx tsc -p tsconfig.json --noEmit` | exit 0 |
  | `npx vite build` | exit 0 |
  | `npx vitest run tests/` | 78 passed, 0 failed, 3 skipped |

- **New tests:**
  - photo shrinking (`tests/web/receipt-image.test.ts`)
  - upload body and photo limits (`tests/server/api.test.ts`)
  - the 2-minute not-started rule (`tests/server/receipts.test.ts`)
  - the Receipt page failure view (`tests/web/pages.test.tsx`)
- **Still to verify on a deployed site:** a real 6–10 MB phone photo against the live Claude API. The target verdicts are unchanged: REQ-NFR3-P95 stays `Unverified`, as the person accepted.

## Re-run after the R-11 and R-12 fixes (2026-11-30)

| Check | Result |
|---|---|
| `npx tsc -p tsconfig.json --noEmit` | exit 0 |
| `npx vite build` | exit 0 |
| `npx vitest run tests/` | 85 passed, 0 failed, 4 skipped |

- **Skipped:** the 4 tests are the Postgres suite, which now includes the new `transition` case. It needs `TEST_DATABASE_URL`.
- **Target verdicts:** unchanged. REQ-NFR3-P95 stays `Unverified`, as the person accepted.

## Re-run after the R-15 and R-16 fixes (2026-11-30)

| Check | Result |
|---|---|
| `npx tsc -p tsconfig.json --noEmit` | exit 0 |
| `npx vite build` | exit 0 |
| `npx vitest run tests/` | 91 passed, 0 failed, 4 skipped (the Postgres suite) |

The target verdicts are unchanged. REQ-NFR3-P95 stays `Unverified`, as the person accepted.

## Re-run after the R-18 and R-19 fixes (2026-11-30)

| Check | Result |
|---|---|
| `npx tsc -p tsconfig.json --noEmit` | exit 0 |
| `npx vite build` | exit 0 |
| `npx vitest run tests/` | 93 passed, 0 failed, 5 skipped (the Postgres suite) |

The target verdicts are unchanged. REQ-NFR3-P95 stays `Unverified`, as the person accepted.

## Re-run after the R-13 and R-17 fixes (2026-11-30)

| Check | Result |
|---|---|
| `npx tsc -p tsconfig.json --noEmit` | exit 0 |
| `npx vite build` | exit 0 |
| `npx vitest run tests/` | 95 passed, 0 failed, 5 skipped |
| `TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/smartpantry_test npx vitest run tests/` | **100 passed, 0 failed** |

- **The Postgres repository suite now runs against a real database.** It used `smartpantry_test` on the project's local Supabase Postgres, with a stub `storage.buckets` table and the migration applied. "Postgres repositories: written, skipped" is now "passed".
- **REQ-NFR3-P95** stays `Unverified`, as the person accepted: it needs a deployed site.
