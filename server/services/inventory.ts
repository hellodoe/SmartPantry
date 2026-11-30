/**
 * Inventory rules (FR2, FR4.2, NFR9): plain deterministic logic, no AI.
 * Events follow the R-01 mapping: add -> food_item_added, edit and discard ->
 * food_item_updated, consume and partial use -> food_item_consumed.
 */
import { isUseSoon, normalizeName, todayInBucharest, urgencyOf, type Urgency } from '../../shared/domain.ts';
import type { FoodItemCreateInput, FoodItemUpdateInput } from '../../shared/schemas.ts';
import type { FoodItem } from '../../shared/types.ts';
import { t } from '../../shared/i18n/ro.ts';
import { ConflictError, NotFoundError, ValidationError } from '../errors.ts';
import type { Actor, FoodItemPatch, ItemFilter, Repositories } from '../ports.ts';
import type { EventService } from './events.ts';

export interface UseSoonItem extends FoodItem {
  urgency: Urgency;
}

export interface InventoryService {
  add(actor: Actor, input: FoodItemCreateInput): Promise<FoodItem>;
  list(actor: Actor, filter?: Omit<ItemFilter, 'status'>): Promise<FoodItem[]>;
  update(actor: Actor, id: string, input: FoodItemUpdateInput): Promise<FoodItem>;
  remove(actor: Actor, id: string): Promise<void>;
  consume(actor: Actor, id: string): Promise<FoodItem>;
  usePart(actor: Actor, id: string, quantityUsed: number): Promise<FoodItem>;
  discard(actor: Actor, id: string): Promise<FoodItem>;
  useSoon(actor: Actor, today?: string): Promise<UseSoonItem[]>;
}

/** Rounds away binary float noise from subtractions such as 1 - 0.7. */
const roundQuantity = (value: number): number => Math.round(value * 1000) / 1000;

export function createInventoryService(repos: Repositories, events: EventService): InventoryService {
  async function requireActive(actor: Actor, id: string): Promise<FoodItem> {
    const item = await repos.items.get(actor.householdId, id);
    if (!item) throw new NotFoundError();
    if (item.status !== 'active') throw new ConflictError();
    return item;
  }

  async function setStatus(actor: Actor, id: string, patch: FoodItemPatch): Promise<FoodItem> {
    const updated = await repos.items.update(actor.householdId, id, patch);
    if (!updated) throw new NotFoundError();
    return updated;
  }

  return {
    async add(actor, input) {
      const item = await repos.items.create({
        householdId: actor.householdId,
        name: input.name,
        nameNormalized: normalizeName(input.name),
        category: input.category,
        quantity: input.quantity,
        unit: input.unit,
        expiryDate: input.expiryDate ?? null,
        location: input.location ?? null,
        status: 'active',
      });
      await events.record(actor, 'food_item_added');
      return item;
    },

    async list(actor, filter = {}) {
      return repos.items.list(actor.householdId, { ...filter, status: 'active' });
    },

    async update(actor, id, input) {
      const patch: FoodItemPatch = { ...input };
      if (input.name !== undefined) patch.nameNormalized = normalizeName(input.name);
      const updated = await repos.items.update(actor.householdId, id, patch);
      if (!updated) throw new NotFoundError();
      await events.record(actor, 'food_item_updated');
      return updated;
    },

    async remove(actor, id) {
      const deleted = await repos.items.delete(actor.householdId, id);
      if (!deleted) throw new NotFoundError();
    },

    async consume(actor, id) {
      await requireActive(actor, id);
      const updated = await setStatus(actor, id, { status: 'consumed' });
      await events.record(actor, 'food_item_consumed');
      return updated;
    },

    /** R-06: 0 < used <= remaining; using everything marks the item consumed. */
    async usePart(actor, id, quantityUsed) {
      const item = await requireActive(actor, id);
      if (!(quantityUsed > 0) || quantityUsed > item.quantity) {
        throw new ValidationError({ quantity: t('validation.useTooMuch') });
      }
      const remaining = roundQuantity(item.quantity - quantityUsed);
      const patch: FoodItemPatch = remaining <= 0 ? { status: 'consumed' } : { quantity: remaining };
      const updated = await setStatus(actor, id, patch);
      await events.record(actor, 'food_item_consumed');
      return updated;
    },

    async discard(actor, id) {
      await requireActive(actor, id);
      const updated = await setStatus(actor, id, { status: 'discarded' });
      await events.record(actor, 'food_item_updated');
      return updated;
    },

    /** FR4.2: expired, urgent and soon items, earliest expiry first. */
    async useSoon(actor, today = todayInBucharest()) {
      const items = await repos.items.list(actor.householdId, { status: 'active' });
      return items
        .map((item) => ({ ...item, urgency: urgencyOf(item.expiryDate, today) }))
        .filter((item) => isUseSoon(item.urgency))
        .sort((a, b) => (a.expiryDate ?? '').localeCompare(b.expiryDate ?? ''));
    },
  };
}
