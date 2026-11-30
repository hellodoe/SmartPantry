# Code Summary — Smart Pantry (poc)

## Files created and modified

All application code is at the workspace root. The record directory only received the ticked plan.

- **Configuration:**
  - `package.json`, `package-lock.json`
  - `tsconfig.json`, `tsconfig.base.json`, `tsconfig.web.json`, `tsconfig.server.json`
  - `vite.config.ts`: the PWA, plus an in-process `/api` for `npm run dev`
  - `vitest.config.ts`
  - `netlify.toml`: build, the `/api/*` redirect, the SPA fallback and the security headers
  - `.env.example`
- **Modified:** `.gitignore`. A block was appended below the AI-DLC block. It ignores `node_modules/`, `dist/`, `.env*` (but keeps `.env.example`), `.netlify/` and `coverage/`. The AI-DLC lines are unchanged.
- **Data model:** `supabase/migrations/0001_init.sql`.
  - 11 tables: `households`, `household_members`, `food_items`, `receipts`, `receipt_lines`, `meal_suggestions`, `shopping_lists`, `shopping_items`, `subscription_intents`, `events`, `ai_usage`.
  - Check constraints, indexes, and row-level security on every table with no policies.
  - The private `receipts` bucket.
- **Shared:**
  - `shared/domain.ts`: categories, units, locations, `normalizeName`, `urgencyOf`, `todayInBucharest`.
  - `shared/schemas.ts`: the zod input schemas and the Romanian field errors.
  - `shared/i18n/ro.ts`: the single Romanian text resource.
  - `shared/types.ts`.
- **Server:**
  - `server/ports.ts`: the adapter interfaces `Repositories`, `AuthProvider`, `FileStorage`, `AiProvider`, `RecipeSource` and `Jobs`.
  - `server/adapters/`:
    - Postgres and in-memory repositories
    - Supabase auth and storage
    - `anthropic-ai.ts`, `ai-recipe-source.ts`
    - inline and Netlify job runners
  - `server/services/`: inventory, receipts, meals, shopping, plans, account, events, report, ai-usage, sample-items.
  - `server/http/`: router, routes, app (request id, auth, validation, error handling, Sentry), node-adapter.
  - `server/container.ts`, `server/errors.ts`, `server/logger.ts`.
- **Functions** in `netlify/functions/`:
  - `api.mts`
  - `process-receipt-background.mts`
  - `generate-meals-background.mts`
  - `receipt-cleanup.mts`, scheduled `@daily`
- **Web** (`web/`):
  - Pages: Login, Inventory, UseSoon, Receipt, Meals, Shopping, Plans, Privacy and Account.
  - Components: ItemForm, ItemActions, ReceiptReview, UrgencyBadge and FieldError.
  - `api.ts` (the only data path), `i18n.ts`, `styles.css` (mobile-first from 360 px), and `public/icon.svg`.
- **Scripts:** `scripts/seed.ts` (FR1.2) and `scripts/pilot-report.ts` (FR9.2).
- **Tests:** `tests/shared/*`, `tests/server/*` and `tests/web/*`, plus the fixtures and helpers.

## Key implementation decisions

- **Ports and adapters (NFR7).** Services depend only on `server/ports.ts`, and `server/container.ts` picks the implementations from env vars. The database is reached through the `postgres` driver and `DATABASE_URL`, so it can move to Amazon RDS.
- **Single access path (NFR6).** The browser talks only to `/api`, and login goes through the API. Supabase keys never reach the browser, and row-level security blocks Supabase's public REST.
- **Claude (closes OQ3):**
  - Model `claude-opus-5-5`, which `AI_MODEL` can override. Calls go through `client.beta.messages.create`, with structured JSON output validated with zod.
  - The server-side refusal fallback (`fallbacks: "default"`) is turned on. A refusal or a truncated answer counts as a failure.
  - Receipts run at effort `medium` with a 120 s timeout. Meal ideas run at effort `low` with a 30 s timeout and no retry.
  - Token usage is stored in `ai_usage` (NFR11). Only the receipt image, or only the minimal meal payload, is sent (NFR8).
- **Background work.** Receipt reading and meal-idea generation run in Netlify background functions, and the web app polls their status. A worker acts only on records that are still `uploaded` or `pending`, so a repeated call can neither reprocess a record nor leak it.
- **Review findings resolved** (listed under the plan's Decisions):
  - R-01 event mapping
  - R-03 seed re-runs skip existing accounts
  - R-05 the target list for missing ingredients
  - R-06 the partial-use rules
  - R-07 a receipt stuck for 10 minutes becomes `failed`
  - R-08 the Europe/Bucharest date
- **Login.** Login is refused, with the generic message, for a user who has no household. This keeps FR8.2 true even if deleting the auth user fails.
- **Category storage.** Categories are stored as English slugs, and the Romanian labels live in `ro.ts`.

## Setup and running (founder)

1. Create a Supabase project in an EU region.
2. Apply `supabase/migrations/0001_init.sql`, for example with `supabase db push` or the SQL editor. This creates the tables and the private `receipts` bucket.
3. Create a Netlify site from the GitHub repo. Set the variables listed in `.env.example`:
   - `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `ANTHROPIC_API_KEY`
   - optionally `AI_MODEL`, `SENTRY_DSN`, `VITE_SENTRY_DSN`
4. Seed the pilot accounts with `npm run seed -- --count 10`, with `SEED_EMAIL_DOMAIN` and the database variables set. It prints each account's credentials once. A re-run skips accounts that already exist.
5. Print the pilot metrics with `npm run report -- --from YYYY-MM-DD --to YYYY-MM-DD`.
6. **Password reset (R-09).** There is no reset screen in this version. Reset a pilot user's password from the Supabase dashboard (Authentication → Users).
7. **Local commands:**
   - `npm install`
   - `npm run dev`
   - `npm test`
   - `npm run typecheck`
   - `npm run build`

## Loop-back 1 (Build and Test, 2026-11-30)

- **Why.** Build and Test found 4 requirements without a test of their own (FR1.2, FR5.5, FR7.1, FR8.1), and several components without a happy-path test. The person chose "Retry with fix", which added plan Step 15. It adds tests only; the application code is unchanged.
- **New test files:**
  - `tests/server/sample-items.test.ts`: 3 tests (FR1.2).
  - `tests/server/anthropic-ai.test.ts`: 7 tests, run against a fake SDK client (NFR7, NFR8, NFR11, FR3.3, FR5.6).
  - `tests/web/pages.test.tsx`: 7 tests in jsdom, covering UseSoon, Receipt, Meals (FR5.5), Shopping, Account, and Privacy (FR8.1).
- **New cases in existing files:**
  - `tests/server/meals.test.ts`: 2 cases (FR5.5).
  - `tests/server/plans-account-report.test.ts`: 1 case (FR7.1).
- **Result.** 20 new tests in total, all passing; no defect was exposed. The plan estimated 10–12; the extra ones are the edge cases that the construction rules require.

## Review fixes R-01 and R-02 (2026-11-30, at the person's request)

- **R-01, photos up to 10 MB (FR3.1): plan Step 16.**
  - New `web/src/receipt-image.ts` shrinks a receipt photo in the browser before upload: at most 2048 px on its longest side, re-encoded as JPEG at quality 0.85, then 0.7, then 0.55, until the photo is at most 3.5 MB.
  - Why 3.5 MB: the AI's 5 MB limit applies to the base64-encoded image, which is 4/3 of the photo's size, so 3.5 MB becomes about 4.67 MB once encoded.
  - On the server, a request body over 5 MB is refused before it is parsed, and a decoded photo over 3.5 MB is refused too. Both answer 400 with the FR3.1 message. The 10 MB FR3.1 limit is still the one the user sees.
  - New text: `receipt.imageUnreadable`.
- **R-02, a receipt that never starts processing (FR3.5): plan Step 17.**
  - A receipt still `uploaded` after 2 minutes, or still `processing` after 10, becomes `failed` with reason `stuck`, and its photo is deleted. This happens both in `get()` and in the daily `cleanup()`.
  - ReceiptPage also stops polling after 12 minutes as a safety net, and shows the FR3.5 failure view with manual entry.
  - Change in behaviour: receipts stuck in `processing` now also have their photo deleted at once. FR3.6 allows this.
- **Tests.** 9 new tests in `tests/web/receipt-image.test.ts`, `tests/server/api.test.ts`, `tests/server/receipts.test.ts` and `tests/web/pages.test.tsx`.
- **Still to check:** a real 6–10 MB phone photo against the live Claude API.

## Review fixes R-11 and R-12 (2026-11-30, at the person's request)

- **R-11, receipt status changes overwriting each other (FR3.2, FR3.5, FR3.6): plan Step 18.**
  - New repository method `transition(householdId, id, from, patch)`. It changes a receipt only while its status is still `from`, and returns `null` otherwise.
    - On Postgres it is a single `update … where status = $from returning *`.
    - In memory, the check and the write happen in one step.
  - The stuck rule (`failStuck`), the job's claim, and its final write all use `transition`.
    - A stuck change that does not match leaves the receipt alone and deletes nothing.
    - A late job makes no AI call.
    - A result that arrives after the receipt was failed as stuck is dropped: its lines are removed again. The AI usage is still recorded.
  - Lines are written just before the `ready` change, so a poll never sees `ready` without its lines.
  - If deleting a photo fails, the path is put back, so the daily cleanup retries it.
- **R-12, photo orientation and location data (FR3.3, NFR8): plan Step 19.**
  - Photos are decoded with `imageOrientation: 'from-image'`.
  - Every photo is re-encoded through a canvas, which removes all metadata, including GPS location.
- **Tests.**
  - 7 new tests: a shared `transition` case for both repositories, 3 race cases for receipts, and 3 image cases. The image cases cover orientation, re-encoding small photos, rejection at the lowest quality, and the white fill under a transparent PNG.
  - One older test was replaced: small photos are now re-encoded instead of passed through.
- **Still open:**
  - The `<canvas>` fallback (for browsers without `OffscreenCanvas`) and the client's 12-minute polling cutoff are untested.
  - The Postgres `transition` runs only with `TEST_DATABASE_URL`.

## Review fixes R-15 and R-16 (2026-11-30, at the person's request)

- **R-15: plan Step 20.**
  - If starting the background job throws, `upload()` now fails the receipt only while it is still `uploaded`, through the shared `failFrom` helper, which uses `transition`.
  - When that change applies, the photo is deleted at once.
  - A receipt the job already moved on is left alone, and the upload returns its current state.
- **R-16: plan Step 21.**
  - The daily `cleanup()` now retries deleting the photo of every `failed` receipt that still has one, whatever its age. It clears the path only after the deletion succeeds.
  - Tests now cover a failed deletion during the stuck rule, the retry the next day, and a retry that fails again.
- **Tests.** 6 new tests in `tests/server/receipts.test.ts`.

## Review fixes R-18 and R-19 (2026-11-30, at the person's request)

- **R-18: plan Step 22.**
  - Kept deliberately: every `failed` receipt that still holds a photo has it deleted at the next daily cleanup. That includes receipts the job failed (`extraction_failed`, `no_food_lines`).
  - FR3.6 allows this ("whichever comes first"), and it keeps personal data for less time.
  - The code comment now states this behaviour, and a test covers it.
- **R-19: plan Step 23.**
  - A new repository method, `listFailedWithPhoto()`, makes the database return only failed receipts that still hold a photo. Before, every failed receipt was read and filtered in code.
  - Known limit: with no index, Postgres scans the `receipts` table once a day. That is negligible at pilot volume.
- **Tests.**
  - New: a cleanup test, and a shared repository case that runs in memory and on Postgres. The Postgres copy skips without `TEST_DATABASE_URL`.
  - Results: 93 passed, 5 skipped.

## Review fixes R-13 and R-17 (2026-11-30, at the person's request)

- **R-13: plan Step 24.** Tests now cover the last two untested receipt paths:
  - the `<canvas>` fallback used when `OffscreenCanvas` is missing
  - ReceiptPage's 12-minute polling cutoff, which ends in the FR3.5 failure view with manual entry and makes no further calls

  No application code changed.
- **R-17: plan Step 25.** The Postgres repository suite ran against a real database, a separate `smartpantry_test` database on the local Supabase Postgres, with the migration applied. Result: 5 of 5 passed, including the `transition` and `listFailedWithPhoto` SQL. The steps to repeat the run are in `unit-test-instructions.md`.

## Test coverage summary

After the R-13 and R-17 fixes: `npx vitest run tests/` gives 19 files passed and 1 skipped; **95 tests passed, 5 skipped, 0 failed**. With `TEST_DATABASE_URL` set to a migrated database, all 100 pass. It was 93 after R-18 and R-19, 91 after R-15 and R-16, 85 after R-11 and R-12, and 78 after R-01 and R-02. The type check and the build pass. After loop-back 1 it was 69 passed. `tsc --noEmit` passes. The first-pass figures below are kept for the record.

| Command | Result |
|---|---|
| `npx vitest run tests/` | 15 files passed and 1 skipped; **49 tests passed, 3 skipped, 0 failed** |
| `npx tsc -p tsconfig.json --noEmit` | passes |
| `npx vite build` | passes; produces the web manifest and the service worker |

By layer:

| Layer | Passed | Covers |
|---|---|---|
| shared | 12 | urgency, normalisation, Bucharest date, input schemas |
| repositories | 3 (+3 skipped) | CRUD and the household filter |
| services | 19 | inventory, receipts, meals, shopping, plans, account deletion, report |
| API and isolation | 8 | login, 401, 400 field messages, Romanian error with request id, cross-household 404 on every record endpoint |
| web | 7 | login error, empty state, delete confirmation, urgency badges, receipt review, plans intent, i18n keys |

No coverage floor applies in the poc scope with the Minimal strategy.

## Tests written but not executed in this stage

- **`tests/server/repositories.pg.test.ts` (3 tests).** These are skipped because `TEST_DATABASE_URL` is not set. They need a disposable Supabase database, local or a branch. Plain Postgres will not work, because the migration's `storage.buckets` insert exists only on Supabase.
- **Not covered by any automated test.** These need the real accounts and are to be checked at Build and Test:
  - the real Supabase auth and storage adapters, and the live Anthropic call (the adapter itself is tested with a fake SDK client)
  - the background and scheduled functions on Netlify
  - `npm run dev`'s in-process API
  - the seed and report scripts against a real database
- **Not executed in CI.** There is no CI configuration in this scope.

## Deviations from the plan

- **Extra type packages installed.** `@types/react@18`, `@types/react-dom@18` and `@types/node` were added. Without them, the plan's own type check cannot pass.
- **No tsconfig project references.** The plan said "with project references". Instead, `tsconfig.json` checks the whole project, and the web and server configs extend `tsconfig.base.json`, so that `tsc --noEmit` type-checks everything.
- **Helper modules the plan does not list.** None of them is a data-model element:
  - a `Jobs` port with inline and Netlify job runners
  - the errors, logger, responses, types and node-adapter modules
  - the services index, ai-usage and sample-items modules
  - the test helpers
- **Test count.** 49 tests run, against the plan's estimate of about 42.

## Open risks for Build and Test

- **Upload size.** Fixed by R-01 (Step 16). A real 6–10 MB phone photo still needs to be checked against the live API.
- **PWA icon.** The manifest has only an SVG icon. 192 and 512 px PNG icons may be needed for installability, on iOS especially (NFR2).
- **Background functions.** Background functions must be available on the Netlify plan in use.
- **Supabase login errors.** How a bad-credentials error is recognised should be checked against the live project.
- **`npm audit`.** It reports 6 moderate vulnerabilities in dependencies. They were not addressed.
- **NFR3.** The p95 response time is to be measured at the API at Build and Test.
