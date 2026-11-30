# Cross-Unit Traceability — Smart Pantry (poc)

This is a zero-Unit build: Code Generation built every requirement as one stage, with no Units. The table comes from `aidlc engine sensor-traceability --stage build-and-test`.

**Verdict: PASS.** All 44 requirement IDs are traced to built files. Nothing is uncovered, and nothing was handed off between Units.

| ID | Covered | Owning stage | Target file |
|---|---|---|---|
| FR1.1 | yes | code-generation | `server/adapters/supabase-auth.ts` |
| FR1.2 | yes | code-generation | `tests/server/sample-items.test.ts` |
| FR1.3 | yes | code-generation | `tests/server/isolation.test.ts` |
| FR2.1 | yes | code-generation | `server/services/inventory.ts` |
| FR2.2 | yes | code-generation | `web/src/pages/InventoryPage.tsx` |
| FR2.3 | yes | code-generation | `tests/web/inventory.test.tsx` |
| FR2.4 | yes | code-generation | `tests/server/inventory.test.ts` |
| FR2.5 | yes | code-generation | `shared/domain.ts` |
| FR2.6 | yes | code-generation | `web/src/pages/InventoryPage.tsx` |
| FR3.1 | yes | code-generation | `web/src/receipt-image.ts` |
| FR3.2 | yes | code-generation | `web/src/pages/ReceiptPage.tsx` |
| FR3.3 | yes | code-generation | `server/adapters/anthropic-ai.ts` |
| FR3.4 | yes | code-generation | `web/src/components/ReceiptReview.tsx` |
| FR3.5 | yes | code-generation | `tests/server/receipts.test.ts` |
| FR3.6 | yes | code-generation | `netlify/functions/receipt-cleanup.mts` |
| FR4.1 | yes | code-generation | `tests/shared/domain.test.ts` |
| FR4.2 | yes | code-generation | `web/src/pages/UseSoonPage.tsx` |
| FR5.1 | yes | code-generation | `web/src/pages/MealsPage.tsx` |
| FR5.2 | yes | code-generation | `server/services/meals.ts` |
| FR5.3 | yes | code-generation | `tests/server/meals.test.ts` |
| FR5.4 | yes | code-generation | `server/services/meals.ts` |
| FR5.5 | yes | code-generation | `tests/server/meals.test.ts` |
| FR5.6 | yes | code-generation | `tests/server/meals.test.ts` |
| FR6.1 | yes | code-generation | `server/services/shopping.ts` |
| FR6.2 | yes | code-generation | `tests/server/shopping.test.ts` |
| FR6.3 | yes | code-generation | `web/src/pages/ShoppingPage.tsx` |
| FR6.4 | yes | code-generation | `tests/server/shopping.test.ts` |
| FR7.1 | yes | code-generation | `tests/server/plans-account-report.test.ts` |
| FR7.2 | yes | code-generation | `tests/web/plans.test.tsx` |
| FR8.1 | yes | code-generation | `tests/web/pages.test.tsx` |
| FR8.2 | yes | code-generation | `server/services/account.ts` |
| FR9.1 | yes | code-generation | `server/services/events.ts` |
| FR9.2 | yes | code-generation | `scripts/pilot-report.ts` |
| NFR1 | yes | code-generation | `shared/i18n/ro.ts` |
| NFR2 | yes | code-generation | `vite.config.ts` |
| NFR3 | yes | code-generation | `supabase/migrations/0001_init.sql` |
| NFR4 | yes | code-generation | `tests/server/isolation.test.ts` |
| NFR5 | yes | code-generation | `server/http/app.ts` |
| NFR6 | yes | code-generation | `web/src/api.ts` |
| NFR7 | yes | code-generation | `tests/server/anthropic-ai.test.ts` |
| NFR8 | yes | code-generation | `tests/server/meals.test.ts` |
| NFR9 | yes | code-generation | `shared/domain.ts` |
| NFR10 | yes | code-generation | `tests/server/api.test.ts` |
| NFR11 | yes | code-generation | `server/services/ai-usage.ts` |

## Notes for the approval gate

- **Updated after loop-back 1 (2026-11-30).**
  - FR1.2, FR5.5, FR7.1 and FR8.1 now point at their tests; so does NFR7, which points at the AI adapter test.
  - Gaps accepted as risk: R-07 (FR1.2's account-creation part), R-08 (the FR8.1 menu link) and R-09 (the FR7.1 page text). See `test-results.md`.
- **NFR3 (p95 under 2 s).** It is traced to the migration's indexes, but it has not been measured; that needs a deployed API. The Code Generation review raised the same point (R-05).
- **NFR2 (installable PWA).** It is traced to the PWA configuration. Installability was not checked in a real browser.
