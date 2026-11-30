# Unit Test Instructions — Smart Pantry (poc)

## Framework setup and configuration

- **Runner:** Vitest, configured in `vitest.config.ts` at the workspace root.
- **Environments:**
  - `tests/shared/**` and `tests/server/**` run in `node`.
  - `tests/web/**` run in `jsdom`, with `tests/setup-web.ts` loading the `@testing-library/jest-dom` matchers.
- **Install once:** `npm install` at the workspace root. All test tooling is in `devDependencies`. No database, cloud account or API key is needed for the default run.

## How to run this build's tests

Run every command from the workspace root, exactly as written.

| What | Command |
|---|---|
| All tests of this build | `npx vitest run tests/` |
| Shared rules and schemas | `npx vitest run tests/shared` |
| Repositories (in-memory; the Postgres file skips without `TEST_DATABASE_URL`) | `npx vitest run tests/server/repositories.memory.test.ts tests/server/repositories.pg.test.ts` |
| Business services | `npx vitest run tests/server/inventory.test.ts tests/server/receipts.test.ts tests/server/meals.test.ts tests/server/shopping.test.ts tests/server/plans-account-report.test.ts` |
| API and household isolation | `npx vitest run tests/server/api.test.ts tests/server/isolation.test.ts` |
| Web components | `npx vitest run tests/web` |
| Review fixes R-13 and R-17 (plan Steps 24 and 25) | `npx vitest run tests/web/receipt-image.test.ts tests/web/pages.test.tsx` |
| Review fixes R-18 and R-19 (plan Steps 22 and 23) | `npx vitest run tests/server/receipts.test.ts tests/server/repositories.memory.test.ts` |
| Review fixes R-15 and R-16 (plan Steps 20 and 21) | `npx vitest run tests/server/receipts.test.ts` |
| Review fixes R-11 and R-12 (plan Steps 18 and 19) | `npx vitest run tests/server/receipts.test.ts tests/server/repositories.memory.test.ts tests/web/receipt-image.test.ts` |
| Review fixes R-01 and R-02 (plan Steps 16 and 17) | `npx vitest run tests/web/receipt-image.test.ts tests/server/api.test.ts tests/server/receipts.test.ts tests/web/pages.test.tsx` |
| Loop-back 1 additions (plan Step 15) | `npx vitest run tests/server/sample-items.test.ts tests/server/meals.test.ts tests/server/plans-account-report.test.ts tests/server/anthropic-ai.test.ts tests/web/pages.test.tsx` |

- **Runner check.** Before the first test step, `npx vitest run tests/` must start and exit without a configuration error. It reports "no test files" until the first tests exist.
- **Optional Postgres suite.** Set `TEST_DATABASE_URL` to a disposable Postgres database with `supabase/migrations/0001_init.sql` applied, then run `npx vitest run tests/server/repositories.pg.test.ts`.
  - **With the local Supabase stack** (`supabase start`; its database is on port 54322). Use a separate database, so the dev database stays untouched:
    1. `psql postgres://postgres:postgres@127.0.0.1:54322/postgres -c "create database smartpantry_test"`
    2. `psql postgres://postgres:postgres@127.0.0.1:54322/smartpantry_test -c "create schema storage; create table storage.buckets (id text primary key, name text not null, public boolean default false);"`. Plain Postgres has no Supabase `storage` schema; this is a stub of it.
    3. `psql postgres://postgres:postgres@127.0.0.1:54322/smartpantry_test -f supabase/migrations/0001_init.sql`
    4. `TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/smartpantry_test npx vitest run tests/server/repositories.pg.test.ts`
  - **Last run (2026-11-30, review finding R-17):** 5 of 5 passed, including the `transition` and `listFailedWithPhoto` cases. Every case rolls back its own transaction.

## Test scope (Minimal strategy)

There are 95 tests that run, plus 5 Postgres tests that skip without `TEST_DATABASE_URL` (100 with it set). Each one is driven by a requirement, and every component has at least one happy-path test:

- **shared:**
  - urgency levels and the Bucharest date (FR4.1)
  - name normalisation (FR6.2)
  - input schemas (FR2.1, FR3.1, FR5.1)
- **repositories:** CRUD, and the household filter returning nothing for another household (FR1.3).
- **services:**
  - inventory (FR2.1–FR2.4, FR4.2)
  - receipts (FR3.3–FR3.6)
  - meals (FR5.2–FR5.4, FR5.6, NFR8, NFR11)
  - shopping (FR6.2–FR6.4)
  - plans, account and report (FR7.2, FR8.2, FR9.2)
- **API:**
  - login and the generic error (FR1.1)
  - 400 field messages (NFR5)
  - a Romanian error with a request id (NFR10)
  - the isolation suite across all record endpoints (NFR4)
- **web:**
  - login error (FR1.1)
  - empty state, delete confirmation and urgency badge (FR2.6, FR2.3, FR4.1)
  - receipt review confirms only kept lines (FR3.4)
  - plans intent message (FR7.2)
  - the Romanian resource covers every used key (NFR1)

## Expected coverage targets

- The poc scope and the Minimal strategy set no line-coverage floor, and no coverage threshold is configured.
- Build and Test runs the full suite. It may report coverage with `npx vitest run tests/ --coverage`; that report is informational only.

## Mocking and stubbing guidance

- **Adapters.** Services and the API are tested through their ports (`server/ports.ts`) with the in-memory adapters:
  - `server/adapters/memory/*`
  - a fake `AuthProvider` that maps test tokens to users
  - an in-memory `FileStorage`
  - a fake `AiProvider` that returns fixed receipt lines and meal ideas, or throws, as each test needs
- **AI adapter.** `tests/server/anthropic-ai.test.ts` passes a fake SDK client (`{ beta: { messages: { create } } }`) through the adapter's `client` option.
- **Images.** `tests/web/receipt-image.test.ts` stubs `createImageBitmap` and `OffscreenCanvas`.
- **No network.** No test calls Supabase, Netlify or Anthropic. The real adapters are exercised at Build and Test against the real accounts.
- **Time.** Tests pass explicit dates to `urgencyOf()` and use Vitest fake timers for the 7-day cleanup, the 10-minute stuck rule and the Bucharest date.
- **Web.** Web tests mock `web/src/api.ts` with `vi.mock`, so components never reach a server.

## Test data management

- Each test builds its own in-memory store through a factory (`tests/server/fixtures.ts`). The factory creates two households, A and B, each with a user, a token and a few items. Tests share no state and need no cleanup.
- The Postgres suite creates its rows in a transaction and rolls it back.
- No real personal data is used. Fixture emails use the `example.test` domain.
