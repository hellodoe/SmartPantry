# Code Generation Plan — Smart Pantry (poc)

## Summary

- Builds: the Smart Pantry core loop. It has a Romanian React PWA, a TypeScript API on Netlify Functions, a Supabase Postgres schema with private EU storage, Claude receipt reading and meal ideas behind adapters, a seed script and a pilot report script.
- Touches: `package.json`, `web/`, `server/`, `shared/`, `netlify/functions/`, `supabase/migrations/0001_init.sql`, `scripts/`, `tests/`, `netlify.toml`, `.env.example`, `.gitignore` (a new block is appended).
- Tests: about 60 Vitest tests. They are unit tests for the schemas, rules and services, API tests with the household-isolation suite, and component tests. Step 15 adds about 10–12 tests after Build and Test loop-back 1. Steps 16–17 fix review findings R-01 (the photo size) and R-02 (a receipt that never starts processing), at the person's request, and add about 9 tests. Steps 18–19 fix R-11 (status changes overwriting each other) and R-12 (photo orientation and location data), at the person's request. Steps 20–21 fix R-15 and R-16, Steps 22–23 fix R-18 and R-19, and Steps 24–25 close R-13 and R-17, at the person's request. A Postgres repository suite is also written; it runs only when `TEST_DATABASE_URL` is set.

## Inputs

- Requirements: `inception/requirements-analysis/requirements.md`. It defines FR1–FR9 and NFR1–NFR11 and is approved.
- Scope is poc and there is no Unit DAG, so this is a single zero-Unit build. No design-stage artifacts exist; the build is scoped from the requirements, as the stage allows.
- Testing Contract: test-after, Minimal strategy. Each layer is implemented first, then its tests are written and run.

## Architecture

- **One repository and one `package.json`** (Node 20+, ESM, TypeScript strict):
  - `web/` holds the React 18 + Vite PWA.
  - `server/` holds the API's modular monolith.
  - `shared/` holds the types, the Romanian text resource and the deterministic rules. Both sides use it.
  - `netlify/functions/` holds the thin function entry points.
- **Single access path (NFR6).** The browser calls only `/api/*`. Login also goes through the API, which calls Supabase Auth on the server side. The browser never holds a Supabase key.
- **Adapters (NFR7):**

  | Interface | Production | Tests | Swap target |
  |---|---|---|---|
  | `Repositories` | Postgres via the `postgres` driver and `DATABASE_URL` | in-memory | Amazon RDS |
  | `AuthProvider` | Supabase Auth | fake | Cognito |
  | `FileStorage` | Supabase Storage, private bucket `receipts` | in-memory | S3 |
  | `AiProvider` | Anthropic Claude via `@anthropic-ai/sdk` | fake | another model |
  | `RecipeSource` | `AiRecipeSource` | — | web recipes |

  - Business services depend only on these interfaces.
  - One composition root (`server/container.ts`) chooses the implementations from env vars.
- **AI model (closes OQ3):** `claude-opus-5-5`. It can be overridden with `AI_MODEL`.
  - The output is structured JSON, validated with zod before use.
  - The request asks for the server-side refusal fallback (`fallbacks: "default"`).
  - Receipts send only the image. Meal ideas send only item names, quantities, units, urgency, servings and time (NFR8).
  - Token usage is recorded on every call (NFR11).
- **Long AI work runs in the background:**
  - Receipt processing and meal-idea generation each run in a Netlify background function.
  - The web app polls the record's status (FR3.2).
  - Meal ideas time out after 30 s. The worker uses an SDK timeout of 30 000 ms, and the web app stops polling after 30 s and shows the error with a retry (FR5.6).

## Decisions

These decisions resolve the review findings accepted at Requirements Analysis.

- **Event mapping (R-01).** Each action logs one event:

  | Action | Event |
  |---|---|
  | Consumed | `food_item_consumed` |
  | Used partly | `food_item_consumed` |
  | Thrown away | `food_item_updated` |
  | Edit | `food_item_updated` |
  | Each confirmed receipt line that becomes an item | `food_item_added` |
  | The receipt confirmation itself | `receipt_confirmed` |

  Seeded items log no event. "First value" is therefore the first `food_item_added` event (A5).
- **Seed re-runs (R-03).** The seed script names accounts `pilot01@<SEED_EMAIL_DOMAIN>` … `pilotNN@…`. On a re-run it skips accounts that already exist and creates only the missing ones. `--count` raises the number of accounts.
- **Which list receives missing ingredients (R-05).** "Add missing to list" goes into a list the user picks. The default is the most recent list, and a list named "Lista de cumpărături" is created if none exists.
- **Partial use (R-06).** The quantity used must be greater than 0 and no more than the remaining quantity.
  - If it equals the remaining quantity, the item is marked consumed.
  - If it is more, the request is rejected with a 400.
- **Stuck receipts (R-07).** A receipt still `processing` 10 minutes after upload is shown and stored as `failed`.
- **Time zone (R-08).** "Today" for expiry urgency is computed in `Europe/Bucharest`.
- **Password reset (R-09).** There is no reset screen in this version; the founder resets a password from the Supabase dashboard. This is recorded in `code-summary.md`.

## Data model (`supabase/migrations/0001_init.sql`)

Every element below is named with the requirement that asks for it. A key, index or created/updated time shares the reason of the element it belongs to.

- **`households`** (FR1.3): `id uuid pk`, `created_at`.
- **`household_members`** (FR1.2, FR1.3; one account = one household for now): `user_id uuid pk` (the auth user), `household_id fk → households on delete cascade`, `created_at`.
- **`food_items`** (FR2.1–FR2.5, FR4.1):
  - `id`, `household_id fk cascade`
  - `name text` (1–100 characters)
  - `name_normalized text` (FR6.2 and A4; lower-case, diacritics removed)
  - `category text` (a check constraint over the 10 FR2.5 values)
  - `quantity numeric > 0`, `unit text` (check: pcs, g, kg, ml, l, pack)
  - `expiry_date date null`
  - `location text null` (check: fridge, freezer, pantry, other)
  - `status text` (active, consumed, discarded; FR2.4)
  - `created_at`, `updated_at`
  - indexes on `(household_id, status)` and `(household_id, name_normalized)`
- **`receipts`** (FR3.1, FR3.2, FR3.5, FR3.6):
  - `id`, `household_id fk cascade`
  - `status text` (uploaded, processing, ready, failed, confirmed, discarded)
  - `storage_path text null`, set to null once the photo is deleted (FR3.6)
  - `failure_reason text null` (FR3.5)
  - `created_at`, `updated_at`
- **`receipt_lines`** (FR3.3, FR3.4):
  - `id`, `receipt_id fk cascade`, `household_id fk cascade`
  - `position int`
  - `name text`
  - `quantity numeric null`, `unit text null`, `price numeric null` (null when not printed; FR3.3)
  - `confidence numeric null`
  - `suggested_category text null` (NFR9: AI proposes categories)
- **`meal_suggestions`** (FR5.1, FR5.2, FR5.6):
  - `id`, `household_id fk cascade`
  - `servings int` (1–8), `time_minutes int` (15, 30 or 60)
  - `status text` (pending, ready, failed)
  - `ideas jsonb null` (each idea holds a title, ingredients split into have and missing, and steps; FR5.3)
  - `created_at`, `updated_at`
- **`shopping_lists`** (FR6.1): `id`, `household_id fk cascade`, `name text`, `created_at`.
- **`shopping_items`** (FR6.1–FR6.4):
  - `id`, `list_id fk cascade`, `household_id fk cascade`
  - `name`, `name_normalized` (FR6.2)
  - `quantity numeric null`, `unit text null`
  - `checked boolean` (FR6.4)
  - `stock_check_resolved boolean` (FR6.3: the user chose to keep the item, so the "you have X" flag is hidden)
  - `created_at`
- **`subscription_intents`** (FR7.2: counted once per user per plan): `user_id`, `household_id fk cascade`, `plan text` (premium or family), `created_at`, primary key `(user_id, plan)`.
- **`events`** (FR9.1):
  - `id`, `household_id fk cascade`, `user_id`
  - `type text` (a check constraint over the 11 event names)
  - `created_at`
  - index on `(user_id, type, created_at)`
- **`ai_usage`** (NFR11): `id`, `household_id fk cascade`, `purpose text` (receipt or meal_ideas), `model text`, `input_tokens int`, `output_tokens int`, `created_at`.
- **Storage bucket `receipts`**, private (NFR5). It is created by the migration.
- **Row-level security** is enabled on every table with no policies (NFR6). Supabase's public REST and anon key cannot read anything. Only the API's database connection can.

## Steps

The traceability IDs come from `requirements.md`.

- [x] **Step 1 — Project structure and production configuration skeleton** (NFR2, NFR5, NFR7)
  - `package.json` with these scripts: `dev`, `build`, `typecheck`, `test`, `seed`, `report`.
  - Dependencies:
    - react, react-dom, react-router-dom
    - zod
    - @anthropic-ai/sdk
    - @supabase/supabase-js
    - postgres
    - @sentry/node, @sentry/react
    - @netlify/functions
  - Dev dependencies:
    - vite, @vitejs/plugin-react, vite-plugin-pwa
    - typescript, tsx
    - vitest, jsdom
    - @testing-library/react, @testing-library/user-event, @testing-library/jest-dom
  - `tsconfig.json` (strict, with project references) and `tsconfig.web.json` / `tsconfig.server.json`.
  - The folder skeleton `web/`, `server/`, `shared/`, `netlify/functions/`, `scripts/`, `tests/`.
  - A new block appended below the AI-DLC block of the existing `.gitignore`. It ignores `node_modules/`, `dist/`, `.env`, `.env.*` (but keeps `!.env.example`), `.netlify/` and `coverage/`. The block is needed so secrets and build output are never committed; the AI-DLC lines stay unchanged.
- [x] **Step 2 — Test runner bootstrap**
  - `vitest.config.ts`. Tests under `tests/server/**` and `tests/shared/**` run in the node environment; `tests/web/**` run in jsdom.
  - `tests/setup-web.ts` (jest-dom matchers).
  - Record and verify the exact command `npx vitest run tests/` (see `unit-test-instructions.md`).
- [x] **Step 3 — Data model and validation: implement** (FR2.1, FR2.5, FR3.1, FR4.1, FR5.1, FR6.1, FR9.1, NFR1, NFR5, NFR9)
  - `supabase/migrations/0001_init.sql`, as in the Data model section.
  - `shared/domain.ts`:
    - the categories, locations, units, plans and event-type constants
    - `normalizeName()` (lower-case, NFD, strip diacritics, collapse spaces)
    - `urgencyOf(expiryDate, today)` (expired, urgent, soon, ok, none)
    - `todayInBucharest()`
  - `shared/schemas.ts`: zod schemas for every API input, covering:
    - food item create and update
    - consume, use-partly and discard actions
    - receipt upload (MIME type and 10 MB limit)
    - receipt confirm lines
    - meal request
    - shopping list and item
    - subscription intent
    - delete confirmation
  - `shared/i18n/ro.ts`: the single Romanian text resource (NFR1), with a typed `t()` helper. The API's field messages and the web UI both read from it.
- [x] **Step 4 — Data model and validation: write and run tests**
  - `tests/shared/domain.test.ts`:
    - urgency boundaries for expired, urgent, soon, ok and no date (FR4.1)
    - `normalizeName` with diacritics and case (FR6.2)
    - Bucharest "today" around midnight UTC (R-08)
  - `tests/shared/schemas.test.ts`:
    - item name 0, 1, 100 and 101 characters; quantity ≤ 0; unknown unit (FR2.1)
    - receipt MIME type and size (FR3.1)
    - servings and time ranges (FR5.1)
  - Run `npx vitest run tests/shared`.
- [x] **Step 5 — Repository and data access: implement** (FR1.3, NFR4, NFR6, NFR7)
  - `server/ports.ts`: the interfaces `Repositories`, `AuthProvider`, `FileStorage`, `AiProvider` and `RecipeSource`.
  - `server/adapters/postgres/*.ts`: SQL repositories. Every query that takes a record id also filters by `household_id` (FR1.3).
  - `server/adapters/memory/*.ts`: in-memory repositories with the same household filter, used by tests and local development without a database.
  - `server/adapters/supabase-auth.ts`: login, refresh, token verification and admin user deletion.
  - `server/adapters/supabase-storage.ts`: upload, signed read for the worker only, delete and list-older-than.
- [x] **Step 6 — Repository and data access: write and run tests**
  - `tests/server/repositories.memory.test.ts`:
    - item CRUD
    - a record fetched with another household's id returns `null` (FR1.3)
  - `tests/server/repositories.pg.test.ts`: the same cases against Postgres. It is skipped unless `TEST_DATABASE_URL` is set.
  - Run `npx vitest run tests/server/repositories.memory.test.ts tests/server/repositories.pg.test.ts`.
- [x] **Step 7 — Business logic: implement** (FR1–FR9, NFR8, NFR9, NFR11)
  - `server/services/inventory.ts`:
    - add, list with filters, edit, delete
    - consume, use partly and discard, with the R-06 rules
    - the "use soon" list (FR2, FR4.2)
  - `server/services/receipts.ts`:
    - upload, including the `receipt_uploaded` event
    - process: calls the AI, stores the lines, `ready` or `failed`
    - confirm: only the posted lines become items
    - discard
    - photo cleanup after 7 days and the 10-minute stuck rule (FR3, R-07)
  - `server/services/meals.ts`:
    - request (`pending`)
    - generate: send the minimised payload to the `RecipeSource`; prefer urgent items; require at least 3 valid ideas or else `failed`; split ingredients into have and missing against the inventory with `normalizeName`
    - mark cooking: `recipe_suggestion_used`
    - add missing to a list (FR5, R-05)
  - `server/services/shopping.ts`:
    - lists and items
    - the stock check computed on read from active items with the same normalized name
    - keep, reduce and remove
    - check and uncheck, which never touch the inventory (FR6)
  - `server/services/plans.ts`: the plan catalogue (FR7.1) and the idempotent intent (FR7.2).
  - `server/services/account.ts`, for deletion (FR8.2). It removes the storage objects, then the household (the database cascade covers items, receipts and lines, lists, suggestions, intents, events and AI usage), then the auth user.
  - `server/services/events.ts`: `record()`, plus `first_login` recorded once per user (FR9.1).
  - `server/services/report.ts`, the pilot metrics as pure functions over event rows (FR9.2):
    - logged-in accounts
    - active users per 7-day period
    - the share active in the last 7 days of each user's first 14 days
    - distinct intent users
    - time to first `food_item_added`
  - `server/adapters/anthropic-ai.ts`, the `AiProvider`:
    - `readReceipt(image)` and `generateMealIdeas(payload)` on `claude-opus-5-5`
    - structured JSON validated with zod, the refusal fallback, and a 30 s timeout for meals
    - typed SDK error handling
    - returns token usage, which the services store in `ai_usage` (NFR11)
    - the prompt states that a value not printed on the receipt stays null (FR3.3)
  - `server/adapters/ai-recipe-source.ts`: the `RecipeSource` built on the `AiProvider` (NFR7, Q4).
- [x] **Step 8 — Business logic: write and run tests**, using in-memory adapters and a fake AI.
  - `tests/server/inventory.test.ts`:
    - add, then list with category and location filters (FR2.1, FR2.2)
    - edit and delete (FR2.3)
    - use partly lowers the quantity; using all of it marks the item consumed; using more is rejected (FR2.4)
    - the use-soon order (FR4.2)
  - `tests/server/receipts.test.ts`:
    - processing stores the lines and nothing enters the inventory before confirmation (FR3.3, FR3.4)
    - an AI failure marks the receipt failed with a reason (FR3.5)
    - confirming deletes the photo and logs one `food_item_added` per line plus `receipt_confirmed` (FR3.6, R-01)
    - the 7-day cleanup and the 10-minute stuck rule (FR3.6, R-07)
  - `tests/server/meals.test.ts`:
    - at least 3 ideas with have and missing split (FR5.2, FR5.3)
    - fewer than 3 ideas leads to `failed` (FR5.6)
    - add missing goes to the chosen or default list (FR5.4)
    - the AI payload holds no email or ids (NFR8)
    - usage is recorded (NFR11)
  - `tests/server/shopping.test.ts`:
    - the stock-check flag with diacritics (FR6.2)
    - keep, reduce and remove (FR6.3)
    - checking leaves the inventory unchanged (FR6.4)
  - `tests/server/plans-account-report.test.ts`:
    - a repeated intent is counted once (FR7.2)
    - account deletion removes the data and the auth user (FR8.2)
    - the report's metric computations, with seeded items excluded (FR9.2)
  - Run `npx vitest run tests/server/inventory.test.ts tests/server/receipts.test.ts tests/server/meals.test.ts tests/server/shopping.test.ts tests/server/plans-account-report.test.ts`.
- [x] **Step 9 — API and endpoints: implement** (FR1–FR8, NFR3, NFR5, NFR10)
  - `server/http/router.ts`: a small method and path router.
  - `server/http/app.ts`:
    - a request id on every request
    - bearer-token authentication through the `AuthProvider`, resolving the household
    - zod validation returning 400 with `{ fields: { name: message } }`
    - an error handler that logs with the request id and returns a generic Romanian message
    - Sentry, when `SENTRY_DSN` is set
  - Routes:
    - `POST /api/auth/login`, `/refresh`, `/logout`
    - `GET/POST /api/items`, `PATCH/DELETE /api/items/:id`, `POST /api/items/:id/consume|use|discard`, `GET /api/items/use-soon`
    - `POST /api/receipts` (multipart or base64 body), `GET /api/receipts/:id`, `POST /api/receipts/:id/confirm|discard`
    - `POST /api/meals`, `GET /api/meals/:id`, `POST /api/meals/:id/cook`, `POST /api/meals/:id/add-missing`
    - `GET/POST /api/lists`, `GET /api/lists/:id`, `POST /api/lists/:id/items`, `PATCH/DELETE /api/lists/:id/items/:itemId`
    - `GET /api/plans`, `POST /api/plans/:plan/intent`
    - `DELETE /api/account`
  - Function entry points:
    - `netlify/functions/api.mts`
    - `netlify/functions/process-receipt-background.mts`
    - `netlify/functions/generate-meals-background.mts`
    - `netlify/functions/receipt-cleanup.mts`, scheduled daily (FR3.6)
- [x] **Step 10 — API and endpoints: write and run tests**
  - `tests/server/api.test.ts`:
    - login success and the generic error (FR1.1)
    - 401 without a token
    - 400 with field messages (NFR5)
    - an unknown error returns the Romanian message and a request id, with no stack trace (NFR10)
  - `tests/server/isolation.test.ts`: for every item, receipt, meal and list endpoint, household B calls with household A's ids and gets 404, and A's data is unchanged (NFR4, FR1.3).
  - Run `npx vitest run tests/server/api.test.ts tests/server/isolation.test.ts`.
- [x] **Step 11 — Frontend: implement** (FR1–FR8, NFR1, NFR2, NFR6)
  - `web/index.html`, `web/src/main.tsx`, `web/src/api.ts` (fetch wrapper, token storage and refresh; `/api` only), `web/src/i18n.ts` (reads `shared/i18n/ro.ts`).
  - Mobile-first CSS from 360 px, with a bottom navigation.
  - Pages:
    - Login, with links to the privacy notice
    - Inventory, with filters, the empty state with two calls to action (FR2.6), and the add/edit form
    - Use soon, with the quick actions
    - Receipt: upload or camera capture, status polling, a review table with editable lines, category and location, and confirm or discard
    - Meal ideas: servings and time, polling with a 30 s cap, retry, "I'm cooking this", and add missing to a chosen list
    - Shopping lists, with the "you have X at home" badge, keep, reduce and remove
    - Plans, with the "I'd subscribe" button and the test message
    - Privacy notice
    - Account, with typed-confirmation delete
  - `data-testid` attributes on interactive elements.
  - `vite-plugin-pwa` manifest (name, Romanian short name, theme, `web/public/icon.svg`) and a service worker for the app shell only.
- [x] **Step 12 — Frontend: write and run tests**
  - `tests/web/login.test.tsx`: the generic error text (FR1.1).
  - `tests/web/inventory.test.tsx`:
    - the empty state shows both calls to action (FR2.6)
    - delete asks for confirmation (FR2.3)
    - the urgency badge labels (FR4.1)
  - `tests/web/receipt-review.test.tsx`: removing a line and confirming sends only the remaining lines (FR3.4).
  - `tests/web/plans.test.tsx`: the intent click shows the test message (FR7.2).
  - `tests/web/i18n.test.ts`: every key used exists in `ro.ts` (NFR1).
  - Run `npx vitest run tests/web`.
- [x] **Step 13 — Environment and build configuration** (FR1.2, FR9.2, NFR5, NFR10)
  - `netlify.toml`:
    - build `vite build`, publish `dist`, functions directory
    - `/api/*` redirected to the `api` function
    - SPA fallback
    - security headers (HSTS, `X-Content-Type-Options`, `Referrer-Policy`)
  - `.env.example`, with no values: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `SENTRY_DSN`, `VITE_SENTRY_DSN`, `SEED_EMAIL_DOMAIN`.
  - `scripts/seed.ts` (FR1.2, R-03): creates N accounts with generated passwords, each with a household and 12 sample items (4 expiring within 7 days), and prints the credentials once.
  - `scripts/pilot-report.ts` (FR9.2): `--from` / `--to`; prints the metrics from `server/services/report.ts`.
  - Run `npx tsc -p tsconfig.json --noEmit` and `npx vite build` to confirm everything compiles.
- [x] **Step 14 — Documentation and traceability**
  - Inline doc comments on the ports, services and adapters.
  - The `code-summary.md` covers:
    - the setup steps: Supabase EU project, applying the migration, Netlify environment, seeding, the report
    - password reset handled by the founder
    - what was not executed
  - `traceability.json`, mapping every FR and NFR sub-ID to its implementation or test file.

- [x] **Step 15 — Missing requirement and component tests (Build and Test loop-back 1)** (FR1.2, FR5.5, FR7.1, FR8.1, NFR7)
  - Build and Test found that 4 requirements and several components had no test of their own. The person chose "Retry with fix".
  - Add only test files (and shared test helpers if needed). Application code stays unchanged, unless a test exposes a real defect; if one does, report it rather than silently changing the behaviour.
  - Tests to add:
    - `tests/server/sample-items.test.ts` (FR1.2): the seed sample inventory has at least 10 items with valid categories and units, and some expire within 7 days of a given date.
    - `tests/server/meals.test.ts`, one more case (FR5.5): marking a ready idea "I'm cooking this" records `recipe_suggestion_used` once and leaves the inventory unchanged.
    - `tests/server/plans-account-report.test.ts`, one more case (FR7.1): the catalogue lists Free, Premium at 3.99 EUR/month and 39.99 EUR/year, and Family at 5.99 EUR/month, with no checkout.
    - `tests/server/anthropic-ai.test.ts` (NFR7, FR3.3, NFR11): the adapter with a mocked SDK client:
      - a valid structured answer is parsed and returns usage
      - `stop_reason: "refusal"` or invalid JSON becomes a typed failure
      - the request carries only the image and the instruction text
    - `tests/web/pages.test.tsx`: one render test each for UseSoon, Receipt, Meals, Shopping, Account and Privacy, with the API mocked. The Privacy case checks FR8.1's content: what is stored, what is sent to the AI provider, photo deletion and how to delete the account.
  - Run `npx vitest run tests/server/sample-items.test.ts tests/server/meals.test.ts tests/server/plans-account-report.test.ts tests/server/anthropic-ai.test.ts tests/web/pages.test.tsx`, then the full `npx vitest run tests/`.

- [x] **Step 16 — Receipt photos up to 10 MB reach the server under the platform limit (review finding R-01)** (FR3.1, NFR8)
  - **Problem.** FR3.1 accepts photos up to 10 MB. The synchronous `api` function accepts request bodies of only about 6 MB, and the Claude API accepts images of at most 5 MB. A 6–10 MB phone photo therefore fails before the app sees it.
  - **Fix: shrink the photo in the browser before upload.** This keeps the single `/api` access path (NFR6), and it also lowers the image tokens per receipt.
    - New `web/src/receipt-image.ts`, exporting `prepareReceiptImage(file)`:
      - A file that is not JPEG, PNG or WebP, or is over `RECEIPT_MAX_BYTES`, is rejected with the existing Romanian "accepted formats" message (FR3.1). This check happens before any processing.
      - Otherwise the image is decoded with `createImageBitmap`. It is scaled so its longest side is at most `RECEIPT_UPLOAD_MAX_EDGE_PX` (2048), never upscaled. It is re-encoded as JPEG at quality 0.85 through a canvas (`OffscreenCanvas` when available, otherwise a `<canvas>` element).
      - If the result is still over `RECEIPT_UPLOAD_MAX_BYTES` (3.5 MB, so the base64 image stays under the AI's 5 MB limit), the step is repeated at quality 0.7 and then 0.55. If it is still too large after that, the upload is rejected with the same message.
      - A file that is already at most 3.5 MB and at most 2048 px is sent unchanged.
      - The function returns a `File` with an accurate `type`.
      - If decoding fails, the Romanian "could not read the image" message is shown. Add that key to `shared/i18n/ro.ts`.
    - Add `RECEIPT_UPLOAD_MAX_EDGE_PX` and `RECEIPT_UPLOAD_MAX_BYTES` to `shared/domain.ts`.
    - **ReceiptPage** calls `prepareReceiptImage` before `api.uploadReceipt`, and shows its errors through the existing `FieldError`.
    - **Server side,** `readReceiptFile` rejects a body over `RECEIPT_UPLOAD_MAX_BODY_BYTES` (5 MB) before parsing, and a decoded photo over `RECEIPT_UPLOAD_MAX_BYTES`, with the FR3.1 message (400). This happens before parsing, as a guard for clients that skip the browser step. FR3.1's 10 MB stays the limit the user sees.
  - **Tests**, written after implementing:
    - `tests/web/receipt-image.test.ts`, in jsdom, with `createImageBitmap` and canvas stubbed:
      - a 9 MB JPEG comes out at most 3.5 MB and at most 2048 px
      - a small file is sent unchanged
      - a GIF, or a file over 10 MB, is rejected with the formats message
      - a decode failure gives the "could not read" error
    - One case in `tests/server/api.test.ts`: a receipt body over 5 MB, and a photo over 3.5 MB in a smaller body, get 400 with the FR3.1 message.
  - Run `npx vitest run tests/web/receipt-image.test.ts tests/server/api.test.ts`.

- [x] **Step 17 — A receipt whose processing never starts ends in a failure the user can act on (review finding R-02)** (FR3.5)
  - **Problem.** The 10-minute stuck rule only covers `processing`. A receipt left in `uploaded` stays there for ever if the background job never starts. That happens with a missing env var, a DB error before the status change, or background functions not available on the plan. ReceiptPage then polls without end.
  - **Fix.**
    - Add `RECEIPT_NOT_STARTED_MS = 2 * 60 * 1000` to `shared/domain.ts`. A background job that has not claimed a receipt within 2 minutes is not going to.
    - In `server/services/receipts.ts`:
      - `get()` marks a receipt `failed`, with reason `stuck`, when it is `uploaded` and older than `RECEIPT_NOT_STARTED_MS`, as well as when it is `processing` and older than `RECEIPT_STUCK_MS`. It deletes the photo the same way the existing stuck path does.
      - `cleanup()` does the same for both statuses, using `listInStatusCreatedBefore('uploaded', …)` alongside the existing `processing` query.
      - The existing FR3.5 Romanian message and manual-entry offer appear unchanged.
    - **ReceiptPage stops polling after 12 minutes,** as a safety net, and shows the FR3.5 failure view with manual entry. With the server rule, the poll normally ends at about 2 minutes.
  - **Tests**, written after implementing:
    - In `tests/server/receipts.test.ts`, with fake timers:
      - an `uploaded` receipt older than 2 minutes reads back as `failed`/`stuck`, and its photo is deleted
      - an `uploaded` receipt younger than 2 minutes stays `uploaded`
      - `cleanup()` fails a stale `uploaded` receipt
    - One case in `tests/web/pages.test.tsx`: the Receipt page shows the failure view and the manual-entry link when the poll returns `failed`.
  - Run `npx vitest run tests/server/receipts.test.ts tests/web/pages.test.tsx`, then the full `npx vitest run tests/`.

- [x] **Step 18 — Receipt status changes only from the status that was read (review finding R-11)** (FR3.2, FR3.5, FR3.6)
  - **Problem.** Status changes read the receipt and then write it unconditionally. So `get()`'s stuck rule can overwrite a `ready` just written by the job, deleting the photo and losing a good extraction. In the other direction, a job that claims a receipt late can turn a receipt the user already saw as failed into `ready`.
  - **Fix: a conditional status change.**
    - Add `transition(householdId, id, from: ReceiptStatus, patch): Promise<Receipt | null>` to `ReceiptRepository` in `server/ports.ts`. It applies `patch` only while the stored status is still `from`, and returns the updated receipt, or `null` when the status no longer matches or the receipt does not exist.
      - **Postgres:** a single `update receipts set … where id = $id and household_id = $hh and status = $from returning *`. This adds no schema change and no data-model element.
      - **In-memory:** the same rule, checked and written in one step.
    - **`failStuck(receipt)`** uses `transition(…, receipt.status, { status: 'failed', failureReason: 'stuck', storagePath: null })`. It deletes the photo only when the transition matched a row. When it returns `null`, `get()` re-reads the receipt and returns the current state.
    - **`process(job)`:**
      - It claims the receipt with `transition(…, 'uploaded', { status: 'processing' })`, and stops (logged at `warn`, no AI call) when the claim returns `null`.
      - Its final write uses `transition(…, 'processing', …)`, for both `ready` (with lines) and `failed`. When that returns `null`, the receipt was failed as stuck in the meantime: the job does not write receipt lines, and logs at `warn`. Receipt lines are written just before the `ready` transition, so a poll never sees `ready` without lines. If that transition does not match, the lines are removed again, keeping the "lines exist only for a ready receipt" invariant.
      - The AI usage is still recorded (the money was spent).
    - **`cleanup()`** uses the same `failStuck`.
  - **Tests**, written after implementing:
    - `tests/server/receipts.test.ts`:
      - A receipt that becomes `ready` between `get()`'s read and its stuck write stays `ready`, and keeps its photo and lines. Simulate this by making the repository's status change after the read, for example with a wrapped in-memory repository.
      - A late `process()` on a receipt already failed as stuck makes no AI call, and leaves it `failed`.
      - If a receipt is failed as stuck while the AI call is in progress, `process()`'s final write does not turn it `ready` and writes no lines.
    - `tests/server/repositories.memory.test.ts`: `transition` applies the patch only from the matching status. The same case goes in `repositories.pg.test.ts`, which still skips without `TEST_DATABASE_URL`.
  - Run `npx vitest run tests/server/receipts.test.ts tests/server/repositories.memory.test.ts`.

- [x] **Step 19 — Upright photos with no location data reach the AI (review finding R-12)** (FR3.3, NFR8)
  - **Problem.**
    - `createImageBitmap(file)` is called without `imageOrientation`, so an older browser can send a sideways receipt.
    - Small photos are sent unchanged, with their EXIF data, which can include GPS location. That weakens NFR8 ("only the receipt image is sent").
  - **Fix**, in `web/src/receipt-image.ts`:
    - Decode with `createImageBitmap(file, { imageOrientation: 'from-image' })`.
    - Always re-encode through the canvas, which drops all metadata: remove the pass-through for small photos. Re-encode at quality 0.85, then 0.7, then 0.55, never upscale, and keep the 2048 px and 3.5 MB limits.
    - Update the doc comment: the limit is 3.5 MB, and the photo is always re-encoded. Also fix the "4 MB" wording in `tests/web/receipt-image.test.ts` (review finding R-14).
  - **Tests**, written after implementing, in `tests/web/receipt-image.test.ts`:
    - the stub asserts `createImageBitmap` receives `{ imageOrientation: 'from-image' }`
    - a small 1200×1600 photo is now re-encoded to `image/jpeg` at the same size, not passed through
    - a photo still over 3.5 MB at quality 0.55 is rejected with the formats message (closes part of R-13)
    - a transparent PNG gets a white fill before it is drawn (closes part of R-13)
  - Run `npx vitest run tests/web/receipt-image.test.ts`, then the full `npx vitest run tests/`, `npx tsc -p tsconfig.json --noEmit` and `npx vite build`.

- [x] **Step 20 — The upload's failure path changes the status only from `uploaded` (review finding R-15)** (FR3.5, FR3.6)
  - **Problem.** When `jobs.processReceipt` throws, `upload()` calls `fail()`, which writes `failed` unconditionally. A network error can be thrown even though the background function did start. In that case `fail()` overwrites a `processing` or `ready` receipt. That wastes the AI call or leaves lines behind, and the photo waits for the 7-day sweep.
  - **Fix**, in `server/services/receipts.ts`:
    - `fail()` uses `repos.receipts.transition(householdId, id, 'uploaded', { status: 'failed', failureReason: reason, storagePath: null })`.
    - When that transition matched, `fail()` deletes the photo with the existing `deletePhoto`. If the deletion fails, it puts the path back the same way `failStuck` does.
    - When it did not match (the job already claimed the receipt), `fail()` changes nothing and logs at `warn`.
    - `upload()` then returns the receipt's current state (re-read). Both callers in `upload()` keep their behaviour otherwise; the storage-upload failure path is still `uploaded`, so it matches.
  - **Tests**, written after implementing, in `tests/server/receipts.test.ts`:
    - The jobs fake throws after the job has moved the receipt to `ready`. `upload()` returns the `ready` receipt, which keeps its lines and photo.
    - The jobs fake throws without starting anything. The receipt ends `failed`/`extraction_failed` and its photo is deleted.
  - Run `npx vitest run tests/server/receipts.test.ts`.

- [x] **Step 21 — A photo whose deletion failed is retried by the next daily cleanup, and this is tested (review finding R-16)** (FR3.6)
  - **Problem.**
    - No test makes `storage.delete` throw during `failStuck`.
    - The comment says "the daily cleanup retries it", but only the 7-day photo sweep picks up such a photo. A failed receipt's photo can therefore stay for up to 7 days.
  - **Fix**, in `server/services/receipts.ts` `cleanup()`: also delete the photo of every `failed` receipt that still has one, whatever its age, using `listInStatusCreatedBefore('failed', now)` filtered to rows with a `storagePath`. Clear the path only after a successful deletion. Count these in the cleanup result. This needs no new repository method and no schema change.
  - **Tests**, written after implementing, in `tests/server/receipts.test.ts`:
    - `storage.delete` throws during `failStuck` (via `get()`). The receipt is `failed`/`stuck` and still holds its `storagePath`.
    - The next `cleanup()` with working storage deletes that photo the same day and clears the path.
    - `cleanup()` does not touch the photo of a `ready` receipt younger than 7 days.
  - Run `npx vitest run tests/server/receipts.test.ts`, then the full `npx vitest run tests/`, `npx tsc -p tsconfig.json --noEmit` and `npx vite build`.

- [x] **Step 22 — Failed receipts' photos are deleted at the next daily cleanup, stated and tested (review finding R-18)** (FR3.6, NFR8)
  - **Problem.** The cleanup loop added in Step 21 deletes the photo of every `failed` receipt, including receipts the job failed (`extraction_failed`, `no_food_lines`). Those photos used to wait for the 7-day sweep. The code comment says only failed deletions are retried, and neither the plan nor any test covers the wider behaviour.
  - **Decision: keep the behaviour.**
    - FR3.6 says photos are deleted after confirmation, after discard, or after 7 days, "whichever comes first". A failed receipt cannot be confirmed, and the app has no re-scan path, so its photo has no further use.
    - Deleting it at the next daily run keeps personal data for less time.
  - **Fix**, in `server/services/receipts.ts`:
    - Correct the comment on the cleanup loop. It now says: every `failed` receipt that still holds a photo has it deleted at the next daily run. That covers a deletion that failed earlier, and a receipt the job failed.
  - **Test**, written after implementing, in `tests/server/receipts.test.ts`:
    - A receipt the job failed with `no_food_lines`, one day old, keeps its photo until `cleanup()` runs.
    - `cleanup()` then deletes the photo, clears `storagePath`, and counts it in `photosDeleted`.
  - Run `npx vitest run tests/server/receipts.test.ts`.

- [x] **Step 23 — The daily cleanup reads only failed receipts that still hold a photo (review finding R-19)** (FR3.6, NFR3)
  - **Problem.** The loop calls `listInStatusCreatedBefore('failed', now)`, which reads every failed receipt ever stored, and only then filters on `storagePath` in code. `failed` is a final status, so the daily cost keeps growing.
  - **Fix: filter in the database.**
    - Add `listFailedWithPhoto(): Promise<Receipt[]>` to `ReceiptRepository` in `server/ports.ts`.
      - **Postgres:** `select * from receipts where status = 'failed' and storage_path is not null`.
      - **In-memory:** the same filter.
    - `cleanup()` uses the new method, and the code filter is removed.
    - This adds a repository method only: no schema change and no new index.
    - **Known limit:** with no index, Postgres still scans the `receipts` table once a day. A pilot of 5–10 households has at most a few thousand rows, so the cost is negligible. A partial index on `(status) where storage_path is not null` can be added in a later migration if the table grows.
  - **Tests**, written after implementing:
    - A shared repository case in `tests/server/repository-cases.ts`, run in `repositories.memory.test.ts` and `repositories.pg.test.ts` (the latter skips without `TEST_DATABASE_URL`). With a failed receipt with a photo, a failed receipt without one, and a `ready` receipt with one, only the first is returned.
    - The existing cleanup tests stay green.
  - Run `npx vitest run tests/server/receipts.test.ts tests/server/repositories.memory.test.ts`, then the full `npx vitest run tests/`, `npx tsc -p tsconfig.json --noEmit` and `npx vite build`.

- [x] **Step 24 — Tests for the remaining untested receipt paths (review finding R-13)** (FR3.1, FR3.5)
  - **What is left.** Steps 16–19 tested the all-qualities-too-large rejection and the white PNG fill. Two paths still have no test:
    - the `<canvas>` fallback in `web/src/receipt-image.ts`, used when `OffscreenCanvas` is undefined
    - ReceiptPage's 12-minute polling cutoff (`RECEIPT_POLL_LIMIT_MS`)
  - **Add test files only.** The application code stays unchanged, unless a test exposes a real defect; if one does, report it.
  - **Tests to add:**
    - In `tests/web/receipt-image.test.ts`: with `OffscreenCanvas` removed, `prepareReceiptImage` draws on a `<canvas>` from `document.createElement` and encodes it with `toBlob('image/jpeg', quality)`. Stub `getContext` and `toBlob`. The result is an `image/jpeg` `File` within the size and edge limits.
    - In `tests/web/pages.test.tsx`, with fake timers: the poll keeps returning `uploaded`. After `RECEIPT_POLL_LIMIT_MS`, the page shows the FR3.5 failure view with the manual-entry link, and makes no further API calls.
  - Run `npx vitest run tests/web/receipt-image.test.ts tests/web/pages.test.tsx`.

- [x] **Step 25 — Run the Postgres repository suite against a real database (review finding R-17)** (NFR4, FR3.6)
  - **How it was run.** The suite was run against a separate throwaway database, `smartpantry_test`, on the project's local Supabase Postgres (port 54322).
    - Plain Postgres has no `storage` schema, so a stub `storage.buckets` table was created first.
    - `supabase/migrations/0001_init.sql` was then applied.
    - The run command was `TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/smartpantry_test npx vitest run tests/server/repositories.pg.test.ts`.
  - **Result:** 5 of 5 passed. These include the `transition` and `listFailedWithPhoto` cases, so the conditional SQL from Steps 18 and 23 is now verified on Postgres.
  - **Recorded in `unit-test-instructions.md`,** so the run can be repeated. This step adds no code.

## Requirement to step map

| Requirement | Steps |
|---|---|
| FR1 (access, households, isolation) | 3, 5, 6, 9, 10, 11, 12, 13 |
| FR2 (inventory) | 3, 4, 7, 8, 9, 11, 12 |
| FR3 (receipt scanning) | 3, 4, 7, 8, 9, 11, 12 |
| FR4 (expiry, use soon) | 3, 4, 7, 8, 11, 12 |
| FR5 (meal ideas) | 3, 4, 7, 8, 9, 11 |
| FR6 (shopping list) | 3, 4, 7, 8, 9, 11 |
| FR7 (plans) | 7, 8, 9, 11, 12 |
| FR8 (privacy, deletion) | 7, 8, 9, 11 |
| FR9 (events, pilot report) | 3, 7, 8, 13 |
| NFR1 language | 3, 11, 12 |
| NFR2 PWA | 1, 11 |
| NFR3 response time | 9 (lean handlers, indexes); measured at Build and Test |
| NFR4 isolation | 5, 6, 10 |
| NFR5 security | 1, 3, 9, 10, 13 |
| NFR6 single access path | 5, 11, data-model RLS |
| NFR7 adapters | 5, 7 |
| NFR8 AI data minimisation | 7, 8 |
| NFR9 deterministic core | 3, 7 |
| NFR10 error visibility | 9, 10, 13 |
| NFR11 AI cost tracking | 7, 8 |

## Notes and risks

- **Background functions.** Receipt and meal-idea work runs in Netlify background functions. If the Netlify plan in use does not offer them, the same handlers can be called synchronously, within the function time limit; Build and Test checks this on the real site.
- **What the tests cannot reach.** These are checked by hand or at Build and Test, not by unit tests:
  - the real Supabase, Netlify and Claude calls
  - the p95 response time (NFR3)
  - PWA installability (NFR2)
- **Existing files.** The approved requirements, `docs/` and the AI-DLC files are not changed. `.gitignore` only gets the appended block in Step 1.

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "org",
  "ordering": "implement each applicable testable layer, then write and run that layer's tests.",
  "scope": "poc",
  "test_strategy": "minimal",
  "project_type": "greenfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    }
  ],
  "obligations": {
    "strategy": "minimal",
    "strategy_volume": [
      "One verifiable test per requirement at the narrowest effective level.",
      "At least one happy-path unit test per component.",
      "Unit tests are the default; a bugfix/security scope floor may require an integration or E2E regression when that is the narrowest level that reproduces the defect."
    ],
    "scope_floor": [
      "Keep the existing test suite green.",
      "This scope adds no extra new-test floor beyond the selected test strategy."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:97bdefa0b0dfb6681c9f98e73e805644f4626c8f85c567117b7e777775aad8b5",
  "contract_sha256": "sha256:5b658c44eb383d5747fa81753fb83939c48af9b94d9994160fbfa50ef3dd5240"
}
```
