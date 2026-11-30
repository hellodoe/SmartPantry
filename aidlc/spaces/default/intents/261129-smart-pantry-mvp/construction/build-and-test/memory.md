<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

- 2026-11-29T20:40:00Z — Target inventory: no nfr-requirements/nfr-design artifacts exist (skipped in poc), so targets come from the Testing Contract; NFR3 (p95) and NFR2 (PWA in browsers) were added from requirements.md because they are measurable and the code review flagged NFR3 as unmeasured.
- 2026-11-29T20:40:00Z — "One verifiable test per requirement" judged by what each test exercises, not only by ID tags; NFR6/NFR9 counted as review-only evidence, not tests.

## Deviations
- 2026-11-30T05:20:09Z — Loop-back 1 to code-generation (person chose "Retry with fix"): add the missing requirement and component tests; NFR3 stays Unverified until a deployed site exists.
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->

- 2026-11-30 (Deviation) Second run after loop-back 1: 69 passed and 3 skipped; TC-TEST-PER-REQ and TC-HAPPY-PER-COMPONENT are now Met. NFR3 p95 is still Unverified, and no fix exists here. Rung 4, no-fix variant: the person chose "Accept failure".
- 2026-11-30 (Interpretation) Re-run after the R-01/R-02 fixes: 78 passed and 3 skipped. NFR3 stays Unverified, as the person already accepted, so the failure question was not asked again.
