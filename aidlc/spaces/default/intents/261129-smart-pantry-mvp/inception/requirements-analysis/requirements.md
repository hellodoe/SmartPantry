# Requirements — Smart Pantry (first version, poc)

Inputs:
- the approved intent (`ideation/intent-capture/intent-statement.md`)
- the answers in `requirements-analysis-questions.md` (cited as Q1 to Q7)
- the PRD (`docs/Smart_Pantry_PRD.md`, cited as PRD §n or PRD FR-nn)
- the Business Case (`docs/Smart_Pantry_Business_Case.md`, cited as BC §n)

Where the two documents disagree, the PRD governs functional requirements and the Business Case governs business decisions, as the request asks.

## Intent Analysis

- **Goal:** put a working prototype of the Smart Pantry core loop in front of real pilot households in Romania. The loop is: know what you have, know what to use first, know what to cook, know what to buy. The pilot then shows whether households use it weekly and would pay for it (intent statement, Q3 of Intent Capture).
- **Primary user:** the family's main shopper (Persona A). One account stands for one household in this version (Q2).
- **Success** is judged by the pilot thresholds, counted as defined in FR9:
  - at least 10 active pilot users
  - at least 40% of them active in the last week of their 14 days
  - at least 5 distinct "I'd subscribe" users
  - first value in under 5 minutes
- **Type:** a new product (greenfield). It spans several components: web app, API, database, file storage, and an AI provider.

## Functional Requirements

### FR1 — Access and households

- **FR1.1** A user can log in with email and password and log out. A wrong email or password shows a generic error message in Romanian, without saying which of the two was wrong. (PRD FR-01, Q2)
- **FR1.2** There is no public sign-up screen. A setup script creates a configurable number of accounts (default 5). Each account gets its own household and a sample inventory of at least 10 food items, some with expiry dates within 7 days. The founder hands these accounts to pilot users. (Q2, Q7)
- **FR1.3** Every food item, receipt, shopping list and meal idea belongs to exactly one household, and a user can read or change only their own household's data. A request for another household's record is answered exactly as if the record did not exist. (PRD §11, PRD §21, Q2)

### FR2 — Inventory

- **FR2.1** A user can add a food item manually with:
  - a name (required, 1–100 characters)
  - a category (required, chosen from the fixed list in FR2.5)
  - an approximate quantity (required, greater than 0) and a unit (pcs, g, kg, ml, l or pack)
  - an optional expiry date
  - an optional storage location

  The item appears in the inventory immediately after it is saved. (PRD FR-03, FR-05, US-01)
- **FR2.2** A user can see the inventory and filter it by category and by storage location. (PRD FR-03, FR-04)
- **FR2.3** A user can edit any field of an item and delete an item. Deleting asks for confirmation. (PRD FR-03, FR-05)
- **FR2.4** A user can mark an item as consumed, used partly (by entering the quantity used, which lowers the remaining quantity), or thrown away. A consumed or thrown-away item leaves the active inventory. (PRD FR-09, PRD §8.4)
- **FR2.5** The categories are a fixed list in Romanian:
  - dairy
  - meat and fish
  - fruit and vegetables
  - bakery
  - dry goods and grains
  - canned and jars
  - frozen
  - drinks
  - sauces and spices
  - other

  Storage locations are fridge, freezer, pantry and other. (PRD FR-04, PRD §11)
- **FR2.6** When the inventory is empty, the screen offers the two ways to start: add an item, or scan a receipt. (PRD §8.1)

### FR3 — Receipt scanning

- **FR3.1** A user can take a photo of a receipt or upload one. Accepted formats are JPEG, PNG or WebP, up to 10 MB. Any other file is rejected with a message naming the accepted formats. (PRD FR-07, US-02)
- **FR3.2** Processing runs in the background. The user sees the receipt's status (uploaded, processing, ready to review, failed) and can leave the screen and come back to it. (PRD §10, US-02)
- **FR3.3** The review screen lists each extracted line with what was printed on the receipt:
  - a proposed product name
  - quantity and unit
  - price
  - a confidence level, when the AI provides one

  The system never invents an expiry date, a quantity or a price that is not printed. The user can type in an expiry date per line. (PRD §11, PRD §12, US-02)
- **FR3.4** On the review screen the user can edit any line, remove a line, and choose a category and storage location. Only the lines the user confirms are added to the inventory. Nothing is added before confirmation. (PRD FR-08, US-02)
- **FR3.5** If extraction fails or finds no food lines, the user sees a message in Romanian and is offered manual entry (FR2.1). (PRD §12)
- **FR3.6** The receipt photo is deleted from storage once the receipt is confirmed or discarded, or 7 days after upload, whichever comes first. The extracted lines are kept. (Q3)

### FR4 — Expiry and "use soon"

- **FR4.1** Every item with an expiry date shows one of four urgency levels:
  - expired (date before today)
  - urgent (today to 2 days ahead)
  - soon (3 to 7 days)
  - ok (more than 7 days)

  Items without a date show "no date". They are never shown as expiring. (PRD FR-06, US-03)
- **FR4.2** A "Use soon" view lists the active items that are expired, urgent or soon, sorted by expiry date (earliest first). Each item has quick actions to mark it consumed, used partly, or thrown away. (PRD §8.4, US-03)

### FR5 — Meal ideas

- **FR5.1** A user asks for meal ideas by choosing a number of servings (1 to 8) and the time available (15, 30 or 60 minutes). (PRD §8.5, US-04)
- **FR5.2** The system returns at least 3 meal ideas in Romanian, built from the household's active inventory. Ingredients from items that are expired, urgent or soon are preferred. Each idea has a title, an ingredient list and short steps. (PRD FR-11, US-04, Q4)
- **FR5.3** Each idea shows its ingredients in two groups: "you have" (matched to inventory items) and "missing". (PRD §11, US-04)
- **FR5.4** With one action, a user can add an idea's missing ingredients to a shopping list. (PRD §8.5, US-04)
- **FR5.5** A user can mark an idea as "I'm cooking this". This records that the idea was used. It does not change the inventory, which the user adjusts with FR2.4. (PRD §15, Q1)
- **FR5.6** If the meal ideas cannot be generated (AI unavailable, timeout, or fewer than 3 usable ideas), the user sees a message in Romanian and a retry action. Nothing partial is shown as a full answer. (PRD §12)

### FR6 — Shopping list

- **FR6.1** A user can create a shopping list and add items manually (name, plus an optional quantity and unit) or from a meal idea (FR5.4). (PRD FR-12, PRD §8.6)
- **FR6.2** When an item is added, the system checks it against the active inventory. If the inventory already holds an item with the same normalized name, the shopping item is flagged "you have X at home", with the quantity at home. (PRD FR-13, US-05)
- **FR6.3** For a flagged item, the user can keep it, reduce its quantity, or remove it. (PRD §8.6, US-05)
- **FR6.4** A user can check and uncheck items. Checking an item never changes the inventory. (PRD FR-12, PRD §11)

### FR7 — Plans page

- **FR7.1** A plans page shows three plans:
  - Free: limited inventory and the basic features
  - Premium: 3.99 EUR/month or 39.99 EUR/year
  - Family: 5.99 EUR/month, with sharing and extended features

  Each plan gets a short description of what it includes. There is no checkout and no payment. (BC §8, BC §13, Q5 and Q7 of Intent Capture)
- **FR7.2** Each paid plan has an "I'd subscribe" button. Clicking it records the user's intent and shows a message: this is a test, nothing is charged, and thank you. Repeat clicks by the same user are counted once per plan. (BC §15, Q1)

### FR8 — Privacy

- **FR8.1** A privacy notice page in Romanian, reachable from the login screen and the app menu, says:
  - what data is stored (account email, food items, receipt lines, shopping lists, meal ideas, usage events)
  - why it is stored
  - what is sent to the AI provider (FR3, FR5)
  - that receipt photos are deleted after processing (FR3.6)
  - how to delete the account (Q3, BC §18)
- **FR8.2** A user can delete their account and all of its data from the app, after typing a confirmation. Deletion removes:
  - the user
  - their household
  - food items, receipts and receipt lines, any remaining receipt photos
  - shopping lists, meal ideas and usage events

  The user is logged out, and logging in with the same account fails afterwards. (Q3, PRD FR-18)

### FR9 — Pilot measurement

- **FR9.1** The system records these product events, each with household, user and time:
  - `first_login`
  - `food_item_added`
  - `food_item_updated`
  - `food_item_consumed`
  - `receipt_uploaded`
  - `receipt_confirmed`
  - `recipe_suggestion_generated`
  - `recipe_suggestion_used`
  - `shopping_list_created`
  - `shopping_item_checked`
  - `subscription_intent_clicked`

  No external analytics tool is used. (PRD §15, Q8 of Intent Capture, Q1)
- **FR9.2** A founder-run report (script or query) prints, for a chosen date range:
  - Pilot accounts that logged in at least once.
  - Active users per 7-day period. A user is active in a period if they added, edited or consumed an item, confirmed a receipt, used a meal idea, or checked a shopping item in it.
  - The share of users active in the last 7 days of their own 14 days. Each user's 14 days start at their first login.
  - Distinct users with at least one subscription intent.
  - Each user's time from first login to their first food item added. Seeded sample items do not count.

  (Q1, Q7)

## Non-Functional Requirements

- **NFR1 — Language.** All user-facing text is in Romanian, and is held in one translation resource rather than written into the components, so another language can be added later. (PRD §10)
- **NFR2 — Platform.**
  - The app is a responsive, installable PWA.
  - It works from 360 px wide phone screens up to desktop, on current Chrome, Safari and Firefox.
  - There are no native apps. (PRD §10, BC §12)
- **NFR3 — Response time.** Standard operations (list, add, edit and delete items, shopping-list changes) respond in under 2 seconds for 95% of requests, measured at the API. Receipt processing and meal-idea generation are excluded. Meal ideas time out after 30 seconds (see FR5.6). (PRD §10)
- **NFR4 — Data isolation.** The API checks household ownership on every read and write. Automated tests prove that a user cannot read, change or delete another household's records through any endpoint. (PRD §10, PRD §21)
- **NFR5 — Security.**
  - All traffic uses HTTPS.
  - Receipt photos are stored in private storage in an EU region, reachable only through the API.
  - Passwords are handled only by the authentication provider.
  - Secrets (database, storage, AI keys) come from environment variables and never reach the browser.
  - Input to every API endpoint is validated. Invalid input gets a 400 response with field-level messages. (PRD §10, construction guardrails)
- **NFR6 — Single access path.** The web app reads and writes data only through the project's own API, never directly against the database or storage. (PRD §17, BC §13)
- **NFR7 — Portability.**
  - Database, authentication, file storage, AI, and the meal-idea recipe source are each reached through an adapter interface.
  - Replacing one implementation needs no change to the web app or the business logic. Examples: Supabase to Amazon RDS or Cognito or S3; Claude to another model; AI recipes to a web-recipe source.
  - The PRD's later target is a move to AWS, and Q4 asks for web recipes later. (PRD §17, BC §13, Q4)
- **NFR8 — AI data minimisation.** For receipts, only the receipt image is sent. For meal ideas, only item names, quantities, units, expiry urgency, servings and time are sent. No email, name or user id is sent to the AI provider. (PRD §12, BC §18)
- **NFR9 — Deterministic core.** Inventory, quantity changes, expiry urgency, the shopping-list stock check, and event counting are plain rules with no AI involved. AI is used only to read receipts, normalize product names, propose categories, and write meal ideas. (PRD §12, BC §9)
- **NFR10 — Error visibility.** Server errors are logged with a request id. When an error-monitoring key is configured (Sentry), unhandled errors are reported there. The user always sees a Romanian error message, never a stack trace. (PRD §10, PRD §17)
- **NFR11 — AI cost tracking.** Every AI call records its purpose (receipt or meal ideas) and the token usage the provider reports, so the cost per receipt and per active user can be computed. (PRD §12, BC §9)

## Constraints

- **Stack**, as fixed by both documents (PRD §17, BC §13, Q5):
  - a React + TypeScript PWA on Netlify
  - a TypeScript API on Netlify Functions, as a modular monolith
  - Supabase in an EU region for PostgreSQL, Storage and Auth
  - a GitHub repository (https://github.com/hellodoe/SmartPantry)
- **Real cloud accounts** (Supabase EU project, Netlify site, Anthropic key) are supplied by the founder through environment variables. (Q5)
- **AI provider:** Anthropic Claude (multimodal), behind the adapter in NFR7. (Q6)
- **Payments:** none in this version. The plans page only. (BC §13, Q5 of Intent Capture)
- **Budget and team:** a solo founder. The MVP budget is about 2,100 EUR, with AI/OCR estimated at 0.10–0.35 EUR per active user per month. (BC §9, BC §10)

## Assumptions

- **A1.** Expiry urgency thresholds (2 and 7 days, FR4.1) and the servings and time choices (FR5.1) are my choice. Neither document sets them. Rationale: they are short enough to act on and simple to explain.
- **A2.** Five seeded accounts, each with at least 10 sample items, is enough to start a pilot of about 10 users. More accounts can be added by re-running the script with a higher count (FR1.2).
- **A3.** The receipt-photo limits (JPEG, PNG or WebP, up to 10 MB, FR3.1) cover phone camera photos. Rationale: common phone formats, kept under typical function payload limits.
- **A4.** Product-name matching for the shopping-list stock check (FR6.2) is a case- and diacritic-insensitive comparison of normalized names. Rationale: it is deterministic (NFR9). Fuzzy matching is left out.
- **A5.** Seeded sample items do not count toward "first value". Only an item the user adds or confirms does (FR9.2).

## Out of Scope

These are left out by the approved intent and the answers:
- notifications, whether email or push (PRD FR-10)
- household invitations and sharing (PRD FR-02 invite, FR-14)
- data export (PRD FR-18 export)
- usage history (PRD FR-15)
- savings estimate (PRD FR-16)
- subscription checkout and payments (PRD FR-17 checkout)
- public sign-up and OAuth sign-in (Q7, Q2)
- web-sourced recipes (Q4, planned for later through NFR7)

These are excluded by both documents (PRD §3, PRD §7, BC §12):
- supermarket integration
- email import
- barcode catalog
- IoT devices
- nutrition and medical advice
- live prices
- native apps

These are also left out of this version:
- suggested shelf-life estimates (PRD §11 allows them only as a confirmed estimate)
- onboarding goal selection (PRD §8.1 step 3)
- staging and production deployment pipelines beyond a single Netlify site

## Open Questions

- **OQ1.** The Free plan's exact limits are not set. PRD §16 says they come after usability tests. The plans page (FR7.1) describes Free only in general terms until then.
- **OQ2.** No retention period is set for data other than receipt photos while an account stays active. Until it is decided, data is kept until the user deletes the account (FR8.2).
- **OQ3.** The Claude model version used for receipts and meal ideas will be chosen at Code Generation, behind the adapter (NFR7).
