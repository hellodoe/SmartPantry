<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-11-29T20:10:00Z — OQ3 closed: Claude model `claude-opus-5-5` (overridable via `AI_MODEL`), with the server-side refusal fallback enabled by default; structured JSON validated with zod.
- 2026-11-29T20:10:00Z — Accepted review findings R-01, R-03, R-05 to R-09 from Requirements Analysis resolved as plan "Decisions" (event mapping, seed re-run, target list, partial use, stuck receipts, Bucharest time zone, founder-run password reset).

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-11-29T20:10:00Z — Receipt processing and meal ideas run as Netlify background functions with client polling, instead of synchronous calls; avoids the synchronous function time limit and gives FR3.2 status for free, at the cost of a plan dependency on background functions (checked at Build and Test).

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
