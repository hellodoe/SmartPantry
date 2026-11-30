# Build and Test Summary — Smart Pantry (poc)

## Overall status

**Build: passing. Unit tests: passing.** Every quality target this stage can check here is met. One target is still open: the p95 response time (NFR3). It can only be measured on a deployed site, and no stage in this plan owns that.

| Check | Result |
|---|---|
| Type check | `npx tsc -p tsconfig.json --noEmit`: exit 0 |
| Build | `npx vite build`: exit 0, PWA bundle in `dist/` |
| Tests | `npx vitest run tests/`: 95 passed, 0 failed, 5 skipped (100 of 100 with the test database) |

- **Prerequisites:** see `build-instructions.md`. Building and running the unit tests needs only Node and npm. Running the app for real needs the founder's Supabase (EU), Netlify and Anthropic accounts.
- **History:** this is the second run. The first run (2026-11-29) found 4 requirements and several components without tests. Loop-back 1 added 20 tests (see `test-results.md` › Loop-Back Log).

## Test type inventory

The strategy is Minimal, so no integration, performance or security instruction files were generated. Unit tests were written at Code Generation:

| Area | Tests |
|---|---|
| Shared rules and schemas | 12 |
| Repositories (in-memory) | 3 |
| Repositories (Postgres) | 5; pass against a real Postgres database |
| Services, including sample-items and the stuck-receipt rule | 28 |
| AI adapter, with a fake SDK client | 7 |
| API, upload limits and household isolation | 8 |
| Web pages, components and photo shrinking (in jsdom) | 20 |

## Coverage expectations

The poc scope with the Minimal strategy sets no line-coverage floor. The Testing Contract requires one verifiable test per requirement, a happy-path test per component, and that the existing suite stays green. The plan has no CI Pipeline.

## Target Verification Matrix

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| TC-SUITE-GREEN | code-generation-plan.md › Testing Contract › scope_floor | Existing test suite green | 95 passed, 0 failed, 5 skipped (100 of 100 with the test database) | `npx vitest run tests/`, exit 0 (test-results.md) | build-and-test | Met |
| TC-TEST-PER-REQ | code-generation-plan.md › Testing Contract › strategy_volume | One verifiable test per requirement, at the narrowest effective level | Every unit-testable functional requirement has a test. FR1.2's account creation (R-07), FR8.1's menu link (R-08) and FR7.1's page text (R-09) were accepted as risk. NFR6 and NFR9 are covered by review. NFR2 and NFR3 need a deployed site or a browser (rows below) | test-results.md › Requirement-level test check | build-and-test | Met |
| TC-HAPPY-PER-COMPONENT | code-generation-plan.md › Testing Contract › strategy_volume | At least one happy-path unit test per component | Every component has one, except the real Supabase adapters, which need credentials | test-results.md › Component happy-path check | build-and-test | Met |
| REQ-NFR3-P95 | requirements.md › NFR3 | p95 under 2 s at the API for standard operations | Not measured | Needs a deployed API with real data. No later stage in this plan owns it | none scheduled | Unverified |
| REQ-NFR2-PWA | requirements.md › NFR2 | Installable, responsive PWA on current Chrome, Safari and Firefox, from 360 px to desktop | The bundle builds with a manifest and a service worker. Pages were rendered in jsdom. No real browser engine was run | `npx vite build` output; `tests/web/**` (jsdom) | none scheduled | Unverified (browser only) |
| TC-CI | org.md › Testing Posture | CI execution before merge (not part of the poc floor) | — | The plan runs no CI Pipeline (ci-pipeline is skipped) | — | N/A |

## Readiness assessment

- **Build-ready:** yes. The code type-checks and bundles cleanly.
- **Test-ready:** yes, for this scope. The suite is green and every requirement and component has its test, with the accepted gaps R-07 to R-09.
- **Deployment-ready:** not verified here. These can only be checked on a deployed site with the founder's accounts:
  - the real adapters (Supabase Auth and Storage, live Claude calls)
  - the background and scheduled functions
  - the p95 response time
  - installability in a real browser

  R-01 (large photos) and R-02 (a receipt that never starts processing) were fixed on 2026-11-30, at the person's request. Still worth doing before a pilot:
  - **R-11 and R-12 were fixed too** (status changes are now conditional; photos are upright and carry no location data). R-15 and R-16 were fixed as well. R-18 and R-19 were fixed too: failed receipts' photos are deliberately deleted at the next daily run, and the cleanup query filters in the database. R-13 and R-17 were closed too: the last untested receipt paths have tests, and the Postgres suite passes against a real database.
  - **Live check:** upload a real 6–10 MB phone photo against the deployed site and the live Claude API.

## Known limitations and outstanding items

- **NFR3 p95** is unmeasured. To measure it after deploying, time about 100 requests per standard operation against the deployed `/api` and take the 95th percentile.
- **`npm audit`** reports 6 moderate advisories in dependencies.
- **PWA icon:** the manifest has only an SVG icon. iOS installs may need 192 and 512 px PNG icons.
- **Password reset** is done by the founder in the Supabase dashboard (R-09 of Requirements). There is no reset screen in the app.
- **No CI pipeline:** tests run only when someone runs them.
