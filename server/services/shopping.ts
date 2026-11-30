/**
 * Shopping lists (FR6). The "you have X at home" stock check is computed on read from
 * active inventory items with the same normalized name (FR6.2, A4, NFR9). Checking an
 * item never touches the inventory (FR6.4).
 */
import { DEFAULT_SHOPPING_LIST_NAME, normalizeName } from '../../shared/domain.ts';
import type { ShoppingItemCreateInput, ShoppingItemPatchInput } from '../../shared/schemas.ts';
import type { AtHome, ShoppingItem, ShoppingItemView, ShoppingList, ShoppingListView } from '../../shared/types.ts';
import { NotFoundError } from '../errors.ts';
import type { Actor, Repositories, ShoppingItemPatch } from '../ports.ts';
import type { EventService } from './events.ts';

export interface ShoppingService {
  createList(actor: Actor, name: string): Promise<ShoppingList>;
  lists(actor: Actor): Promise<ShoppingList[]>;
  getList(actor: Actor, listId: string): Promise<ShoppingListView>;
  addItem(actor: Actor, listId: string, input: ShoppingItemCreateInput): Promise<ShoppingItemView>;
  updateItem(actor: Actor, listId: string, itemId: string, patch: ShoppingItemPatchInput): Promise<ShoppingItemView>;
  removeItem(actor: Actor, listId: string, itemId: string): Promise<void>;
  /** R-05: the chosen list, else the most recent one, else a new default list. */
  resolveTargetList(actor: Actor, listId?: string): Promise<ShoppingList>;
}

export function createShoppingService(repos: Repositories, events: EventService): ShoppingService {
  async function withStock(householdId: string, items: ShoppingItem[]): Promise<ShoppingItemView[]> {
    const names = [...new Set(items.map((item) => item.nameNormalized))];
    const stock = await repos.items.findActiveByNormalizedNames(householdId, names);
    const byName = new Map<string, AtHome[]>();
    for (const item of stock) {
      const entries = byName.get(item.nameNormalized) ?? [];
      entries.push({ quantity: item.quantity, unit: item.unit });
      byName.set(item.nameNormalized, entries);
    }
    return items.map((item) => ({
      ...item,
      atHome: item.stockCheckResolved ? null : (byName.get(item.nameNormalized) ?? null),
    }));
  }

  async function requireList(actor: Actor, listId: string): Promise<ShoppingList> {
    const list = await repos.lists.get(actor.householdId, listId);
    if (!list) throw new NotFoundError();
    return list;
  }

  async function single(actor: Actor, item: ShoppingItem): Promise<ShoppingItemView> {
    const [view] = await withStock(actor.householdId, [item]);
    return view!;
  }

  const service: ShoppingService = {
    async createList(actor, name) {
      const list = await repos.lists.create(actor.householdId, name);
      await events.record(actor, 'shopping_list_created');
      return list;
    },

    async lists(actor) {
      return repos.lists.list(actor.householdId);
    },

    async getList(actor, listId) {
      const list = await requireList(actor, listId);
      const items = await repos.shoppingItems.listForList(actor.householdId, listId);
      return { ...list, items: await withStock(actor.householdId, items) };
    },

    async addItem(actor, listId, input) {
      await requireList(actor, listId);
      const item = await repos.shoppingItems.create({
        listId,
        householdId: actor.householdId,
        name: input.name,
        nameNormalized: normalizeName(input.name),
        quantity: input.quantity ?? null,
        unit: input.unit ?? null,
      });
      return single(actor, item);
    },

    /** FR6.3 keep / reduce, FR6.4 check / uncheck. */
    async updateItem(actor, listId, itemId, input) {
      const patch: ShoppingItemPatch = {};
      if (input.checked !== undefined) patch.checked = input.checked;
      if (input.keep) patch.stockCheckResolved = true;
      if (input.quantity !== undefined) {
        patch.quantity = input.quantity;
        patch.stockCheckResolved = true;
      }
      const updated = await repos.shoppingItems.update(actor.householdId, listId, itemId, patch);
      if (!updated) throw new NotFoundError();
      if (input.checked === true) await events.record(actor, 'shopping_item_checked');
      return single(actor, updated);
    },

    async removeItem(actor, listId, itemId) {
      const deleted = await repos.shoppingItems.delete(actor.householdId, listId, itemId);
      if (!deleted) throw new NotFoundError();
    },

    async resolveTargetList(actor, listId) {
      if (listId) return requireList(actor, listId);
      const [latest] = await repos.lists.list(actor.householdId);
      return latest ?? service.createList(actor, DEFAULT_SHOPPING_LIST_NAME);
    },
  };
  return service;
}
