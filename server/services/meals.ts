/**
 * Meal ideas (FR5). A request is stored as `pending` and generated in the background.
 * Generation sends only the minimised payload to the `RecipeSource` (NFR8), prefers
 * items that expire soon, requires at least 3 usable ideas (FR5.6), and splits each
 * idea's ingredients into "you have" / "missing" by normalized name (FR5.3, NFR9).
 */
import { MIN_MEAL_IDEAS, UNITS, normalizeName, todayInBucharest, urgencyOf, type Unit, type Urgency } from '../../shared/domain.ts';
import type { AddMissingInput, MealRequestInput } from '../../shared/schemas.ts';
import type { FoodItem, MealIdea, MealSuggestion, ShoppingItemView, ShoppingList } from '../../shared/types.ts';
import { t } from '../../shared/i18n/ro.ts';
import { ConflictError, NotFoundError, ValidationError } from '../errors.ts';
import type { Logger } from '../logger.ts';
import { AiError, type Actor, type Jobs, type MealIdeasPayload, type MealJob, type RawMealIdea, type RecipeSource, type Repositories } from '../ports.ts';
import { recordAiUsage } from './ai-usage.ts';
import type { EventService } from './events.ts';
import type { ShoppingService } from './shopping.ts';

export interface MealService {
  request(actor: Actor, input: MealRequestInput): Promise<MealSuggestion>;
  get(actor: Actor, id: string): Promise<MealSuggestion>;
  generate(job: MealJob): Promise<void>;
  markCooking(actor: Actor, id: string): Promise<void>;
  addMissing(actor: Actor, id: string, input: AddMissingInput): Promise<{ list: ShoppingList; added: ShoppingItemView[] }>;
}

export interface MealDeps {
  repos: Repositories;
  recipes: RecipeSource;
  jobs: Jobs;
  events: EventService;
  shopping: ShoppingService;
  logger: Logger;
}

const URGENCY_RANK: Record<Urgency, number> = { expired: 0, urgent: 1, soon: 2, ok: 3, none: 4 };

/** Keeps an ingredient unit only when it is one of the app's units (FR2.1). */
function toKnownUnit(unit: string | null): Unit | null {
  return unit !== null && (UNITS as readonly string[]).includes(unit) ? (unit as Unit) : null;
}

/** NFR8: names, quantities, units, urgency, servings and time only. Most urgent first. */
export function buildMealPayload(items: FoodItem[], servings: number, timeMinutes: number, today: string): MealIdeasPayload {
  const ranked = items
    .map((item) => ({ name: item.name, quantity: item.quantity, unit: item.unit, urgency: urgencyOf(item.expiryDate, today) }))
    .sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency]);
  return { servings, timeMinutes, items: ranked };
}

function isUsable(idea: RawMealIdea): boolean {
  return (
    idea.title.trim().length > 0 &&
    idea.ingredients.some((ingredient) => ingredient.name.trim().length > 0) &&
    idea.steps.some((step) => step.trim().length > 0)
  );
}

/** FR5.3: split ingredients against the active inventory. */
export function splitIngredients(idea: RawMealIdea, inventory: FoodItem[]): MealIdea {
  const have = new Set(inventory.map((item) => item.nameNormalized));
  const ingredients = idea.ingredients.filter((ingredient) => ingredient.name.trim().length > 0);
  return {
    title: idea.title.trim(),
    ingredients: {
      have: ingredients.filter((ingredient) => have.has(normalizeName(ingredient.name))),
      missing: ingredients.filter((ingredient) => !have.has(normalizeName(ingredient.name))),
    },
    steps: idea.steps.map((step) => step.trim()).filter((step) => step.length > 0),
  };
}

export function createMealService(deps: MealDeps): MealService {
  const { repos, recipes, jobs, events, shopping, logger } = deps;

  async function requireMeal(actor: Actor, id: string): Promise<MealSuggestion> {
    const meal = await repos.meals.get(actor.householdId, id);
    if (!meal) throw new NotFoundError();
    return meal;
  }

  async function produceIdeas(meal: MealSuggestion): Promise<MealIdea[] | null> {
    const inventory = await repos.items.list(meal.householdId, { status: 'active' });
    const payload = buildMealPayload(inventory, meal.servings, meal.timeMinutes, todayInBucharest());
    const result = await recipes.suggest(payload);
    await recordAiUsage(repos, meal.householdId, 'meal_ideas', result.usage);
    const usable = result.ideas.filter(isUsable);
    if (usable.length < MIN_MEAL_IDEAS) {
      logger.log('warn', 'Too few usable meal ideas', { mealId: meal.id, usable: usable.length });
      return null;
    }
    return usable.map((idea) => splitIngredients(idea, inventory));
  }

  return {
    async request(actor, input) {
      const meal = await repos.meals.create({ householdId: actor.householdId, servings: input.servings, timeMinutes: input.timeMinutes });
      try {
        await jobs.generateMeals({ mealId: meal.id, householdId: actor.householdId, userId: actor.userId });
      } catch (error) {
        logger.log('error', 'Could not start meal generation', { mealId: meal.id, error });
        return (await repos.meals.update(actor.householdId, meal.id, { status: 'failed' })) ?? meal;
      }
      return (await repos.meals.get(actor.householdId, meal.id)) ?? meal;
    },

    async get(actor, id) {
      return requireMeal(actor, id);
    },

    async generate(job) {
      const meal = await repos.meals.get(job.householdId, job.mealId);
      if (!meal || meal.status !== 'pending') {
        logger.log('warn', 'Meal job skipped: not pending', { mealId: job.mealId });
        return;
      }
      try {
        const ideas = await produceIdeas(meal);
        if (!ideas) {
          await repos.meals.update(meal.householdId, meal.id, { status: 'failed' });
          return;
        }
        await repos.meals.update(meal.householdId, meal.id, { status: 'ready', ideas });
        await events.record({ userId: job.userId, householdId: job.householdId }, 'recipe_suggestion_generated');
      } catch (error) {
        if (error instanceof AiError) await recordAiUsage(repos, meal.householdId, 'meal_ideas', error.usage);
        logger.log('error', 'Meal idea generation failed', { mealId: meal.id, error });
        await repos.meals.update(meal.householdId, meal.id, { status: 'failed' });
      }
    },

    /** FR5.5: records the use; the inventory is adjusted by the user (FR2.4). */
    async markCooking(actor, id) {
      const meal = await requireMeal(actor, id);
      if (meal.status !== 'ready') throw new ConflictError();
      await events.record(actor, 'recipe_suggestion_used');
    },

    /** FR5.4, R-05. */
    async addMissing(actor, id, input) {
      const meal = await requireMeal(actor, id);
      if (meal.status !== 'ready' || !meal.ideas) throw new ConflictError();
      const idea = meal.ideas[input.ideaIndex];
      if (!idea) throw new ValidationError({ ideaIndex: t('validation.invalid') });
      const list = await shopping.resolveTargetList(actor, input.listId);
      const added: ShoppingItemView[] = [];
      for (const ingredient of idea.ingredients.missing) {
        added.push(
          await shopping.addItem(actor, list.id, {
            name: ingredient.name.slice(0, 100),
            quantity: ingredient.quantity !== null && ingredient.quantity > 0 ? ingredient.quantity : null,
            unit: toKnownUnit(ingredient.unit),
          }),
        );
      }
      return { list, added };
    },
  };
}
