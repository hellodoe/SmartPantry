/**
 * Wires the business services over the ports. Cheap to call: services are plain
 * closures, so the composition root can build them per request (e.g. with a `Jobs`
 * adapter bound to the request's origin).
 */
import type { Logger } from '../logger.ts';
import type { AiProvider, AuthProvider, FileStorage, Jobs, RecipeSource, Repositories } from '../ports.ts';
import { createAccountService, type AccountService } from './account.ts';
import { createEventService, type EventService } from './events.ts';
import { createInventoryService, type InventoryService } from './inventory.ts';
import { createMealService, type MealService } from './meals.ts';
import { createPlanService, type PlanService } from './plans.ts';
import { createReceiptService, type ReceiptService } from './receipts.ts';
import { createShoppingService, type ShoppingService } from './shopping.ts';

export interface ServiceDeps {
  repos: Repositories;
  storage: FileStorage;
  auth: AuthProvider;
  ai: AiProvider;
  recipes: RecipeSource;
  jobs: Jobs;
  logger: Logger;
}

export interface Services {
  events: EventService;
  inventory: InventoryService;
  receipts: ReceiptService;
  meals: MealService;
  shopping: ShoppingService;
  plans: PlanService;
  account: AccountService;
}

export function createServices(deps: ServiceDeps): Services {
  const events = createEventService(deps.repos);
  const shopping = createShoppingService(deps.repos, events);
  return {
    events,
    inventory: createInventoryService(deps.repos, events),
    receipts: createReceiptService({ ...deps, events }),
    meals: createMealService({ ...deps, events, shopping }),
    shopping,
    plans: createPlanService(deps.repos, events),
    account: createAccountService(deps.repos, deps.storage, deps.auth),
  };
}
