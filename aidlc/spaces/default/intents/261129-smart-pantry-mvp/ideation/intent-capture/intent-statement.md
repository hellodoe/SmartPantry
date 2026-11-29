# Intent Statement — Smart Pantry

## Problem Statement

Smart Pantry is a SaaS application meant to help households reduce food waste and save money on grocery shopping. [desc]

Households have no up-to-date view of the food they already have. As a result they buy duplicates, forget what has to be eaten soon, and plan meals without looking at their stock. The product is positioned as a food-budget savings assistant, not only a food inventory. [Q1]

## Target Customer

- Primary: households in Romania. This first version is designed first for the family's main shopper (Persona A), who does the main shopping, watches the spending, and wants to avoid waste. [Q1]
- Secondary: the busy couple (Persona B) and the person living alone (Persona C). They are served by the same product but are not its design focus for this first version. [Q1]
- How they benefit: they see what they already have, so they buy fewer duplicates. They know which food to use before it expires. They get meal ideas built from their own stock and a shopping list that checks against it. [Q1] [Q6]

## Success Metrics

This first version is judged by the pilot thresholds: [Q2]

| Measure | Target | Source |
|---------|--------|--------|
| Active pilot users | At least 10 | [Q2] |
| Concrete payment intents | At least 5, counted from the "I'd subscribe" button on the plans page | [Q2] [Q7] |
| Pilot users active in the last week of a 14-day test | At least 40% | [Q2] |
| Time to first value for a new user | Under 5 minutes | [Q2] |

- These measures are computed from a minimal set of in-app product events: sign-up, first item added, receipt confirmed, meal idea used, shopping list created, and shopping item checked. No external analytics tool is used. [Q8]

## Initiative Trigger

- Validation has not been done. This build is the working prototype used to run the validation and the pilot, so the pilot thresholds above act as the go/no-go evidence. [Q3]
- The request asks for a production-minded result, so the prototype is built to be used by real pilot households, not as a throwaway demo. [desc] [Q3]

## Initial Scope Signal

- Workflow-selected scope: `poc` (workflow-selected). [scope]
- User-confirmed product boundary. This first version is the core loop only: [Q6]
  - a food inventory [Q6]
  - receipt scanning, where nothing enters the inventory until the user confirms it [Q6]
  - a view of food that is close to expiry [Q6]
  - meal ideas built from the stock [Q6]
  - a shopping list that checks the inventory [Q6]
- Also in this first version: a plans page showing Free, Premium and Family, with a counted "I'd subscribe" button. There is no checkout and no charging. [Q5] [Q7]
- Left out of this first version: notifications, invitations and household sharing, data export and deletion, and any analytics beyond the minimal in-app events listed under Success Metrics. [Q6] [Q8]

## Assumptions & Open Questions

None.
