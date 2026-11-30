# Build Instructions — Smart Pantry (poc)

## Prerequisites

- Node.js 20 or newer (verified here on Node 24.6.0) and npm 10 or newer (verified on npm 11.7.0).
- **For running against real services** (not needed to build or run the unit tests):
  - a Supabase project in an EU region
  - a Netlify site linked to the GitHub repository
  - an Anthropic API key

## Dependency installation

Run from the workspace root:

```bash
npm install
```

`package-lock.json` pins the versions. `npm audit` currently reports 6 moderate advisories in transitive dependencies (see Known limitations in `build-and-test-summary.md`).

## Environment setup

Copy `.env.example` to `.env` for local runs, or set the same variables in the Netlify site settings. Never commit `.env`; `.gitignore` excludes it.

| Variable | Used by | Required |
|---|---|---|
| `DATABASE_URL` | API, seed, report | yes, for real data |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` | API (auth, storage) | yes, for real data |
| `ANTHROPIC_API_KEY` | receipt reading, meal ideas | yes, for AI features |
| `AI_MODEL` | AI adapter | no (default `claude-opus-5-5`) |
| `SENTRY_DSN`, `VITE_SENTRY_DSN` | error reporting | no |
| `SEED_EMAIL_DOMAIN` | seed script | yes, for seeding |
| `TEST_DATABASE_URL` | Postgres repository tests | no (tests skip without it) |

The database schema is set up by applying `supabase/migrations/0001_init.sql` to the Supabase project, with `supabase db push` or the SQL editor. The migration also creates the private `receipts` storage bucket, so it must run on Supabase, not on plain Postgres.

## Build commands

```bash
npx tsc -p tsconfig.json --noEmit   # type-check web, server, shared, scripts and tests
npx vite build                      # bundle the PWA into dist/ (manifest + service worker)
```

Netlify runs `vite build` (from `netlify.toml`) and bundles the functions in `netlify/functions/` itself.

## Build verification

- `npx tsc -p tsconfig.json --noEmit` must exit 0 with no output.
- `npx vite build` must exit 0, report "PWA ... files generated", and write `dist/index.html`, `dist/manifest.webmanifest` and `dist/sw.js`.
- `npx vitest run tests/` must report 0 failed tests. Without `TEST_DATABASE_URL`, 3 Postgres tests are skipped.

## Troubleshooting

- **`tsc` reports missing React or Node types.** Run `npm install` again: `@types/react`, `@types/react-dom` and `@types/node` are dev dependencies.
- **Netlify deploy fails on functions.** Check that the functions directory in `netlify.toml` is `netlify/functions`, and that the Node version on Netlify is 20 or newer.
- **Receipt or meal jobs never finish on the deployed site.** Check that background functions are available on your Netlify plan, and that `DATABASE_URL` and `ANTHROPIC_API_KEY` are set for all functions, not only for builds.
- **The migration fails on `storage.buckets`.** It is being applied to plain Postgres. Apply it to the Supabase project instead.

## Sources

- **Code Generation plan:** `construction/code-generation/code-generation-plan.md`, Steps 1–15.
- **Test commands:** taken from `construction/code-generation/unit-test-instructions.md`, including the loop-back 1 additions.
- **Setup and environment variables:** taken from `construction/code-generation/code-summary.md` › Setup and running (founder).
