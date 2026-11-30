/**
 * In-memory `Repositories` for tests and local development without a database.
 * Same contract as the Postgres adapter, including the household filter on every
 * id lookup (FR1.3) and the cascade on household deletion (FR8.2).
 * Records are copied in and out so callers never mutate the store by accident.
 */
import { randomUUID } from 'node:crypto';
import type {
  AiUsageRow,
  EventRow,
  FoodItem,
  MealSuggestion,
  Receipt,
  ReceiptLine,
  ShoppingItem,
  ShoppingList,
  SubscriptionIntent,
} from '../../../shared/types.ts';
import type { ItemFilter, Repositories } from '../../ports.ts';

interface Tables {
  households: Map<string, { id: string; createdAt: string }>;
  members: Map<string, string>;
  items: Map<string, FoodItem>;
  receipts: Map<string, Receipt>;
  receiptLines: Map<string, ReceiptLine>;
  meals: Map<string, MealSuggestion>;
  lists: Map<string, ShoppingList>;
  shoppingItems: Map<string, ShoppingItem>;
  intents: SubscriptionIntent[];
  events: EventRow[];
  aiUsage: AiUsageRow[];
}

const now = (): string => new Date().toISOString();
const copy = <T>(value: T): T => structuredClone(value);

function owned<T extends { householdId: string }>(map: Map<string, T>, householdId: string, id: string): T | null {
  const record = map.get(id);
  return record && record.householdId === householdId ? record : null;
}

function deleteWhere<T extends { householdId: string }>(map: Map<string, T>, householdId: string): void {
  for (const [id, record] of map) {
    if (record.householdId === householdId) map.delete(id);
  }
}

function matchesFilter(item: FoodItem, filter: ItemFilter): boolean {
  return (
    (!filter.status || item.status === filter.status) &&
    (!filter.category || item.category === filter.category) &&
    (!filter.location || item.location === filter.location)
  );
}

/** Creates an empty in-memory store. Each call is fully independent. */
export function createMemoryRepositories(): Repositories {
  const db: Tables = {
    households: new Map(),
    members: new Map(),
    items: new Map(),
    receipts: new Map(),
    receiptLines: new Map(),
    meals: new Map(),
    lists: new Map(),
    shoppingItems: new Map(),
    intents: [],
    events: [],
    aiUsage: [],
  };

  return {
    households: {
      async createForUser(userId) {
        const id = randomUUID();
        db.households.set(id, { id, createdAt: now() });
        db.members.set(userId, id);
        return id;
      },
      async findForUser(userId) {
        return db.members.get(userId) ?? null;
      },
      async delete(householdId) {
        db.households.delete(householdId);
        for (const [userId, hh] of db.members) if (hh === householdId) db.members.delete(userId);
        deleteWhere(db.items, householdId);
        deleteWhere(db.receipts, householdId);
        deleteWhere(db.receiptLines, householdId);
        deleteWhere(db.meals, householdId);
        deleteWhere(db.lists, householdId);
        deleteWhere(db.shoppingItems, householdId);
        db.intents = db.intents.filter((row) => row.householdId !== householdId);
        db.events = db.events.filter((row) => row.householdId !== householdId);
        db.aiUsage = db.aiUsage.filter((row) => row.householdId !== householdId);
      },
    },

    items: {
      async create(input) {
        const item: FoodItem = { ...input, id: randomUUID(), createdAt: now(), updatedAt: now() };
        db.items.set(item.id, item);
        return copy(item);
      },
      async get(householdId, id) {
        const item = owned(db.items, householdId, id);
        return item ? copy(item) : null;
      },
      async list(householdId, filter = {}) {
        return [...db.items.values()]
          .filter((item) => item.householdId === householdId && matchesFilter(item, filter))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(copy);
      },
      async update(householdId, id, patch) {
        const item = owned(db.items, householdId, id);
        if (!item) return null;
        const updated: FoodItem = { ...item, ...patch, updatedAt: now() };
        db.items.set(id, updated);
        return copy(updated);
      },
      async delete(householdId, id) {
        if (!owned(db.items, householdId, id)) return false;
        return db.items.delete(id);
      },
      async findActiveByNormalizedNames(householdId, names) {
        const wanted = new Set(names);
        return [...db.items.values()]
          .filter((item) => item.householdId === householdId && item.status === 'active' && wanted.has(item.nameNormalized))
          .map(copy);
      },
    },

    receipts: {
      async create(householdId) {
        const receipt: Receipt = {
          id: randomUUID(),
          householdId,
          status: 'uploaded',
          storagePath: null,
          failureReason: null,
          createdAt: now(),
          updatedAt: now(),
        };
        db.receipts.set(receipt.id, receipt);
        return copy(receipt);
      },
      async get(householdId, id) {
        const receipt = owned(db.receipts, householdId, id);
        return receipt ? copy(receipt) : null;
      },
      async update(householdId, id, patch) {
        const receipt = owned(db.receipts, householdId, id);
        if (!receipt) return null;
        const updated: Receipt = { ...receipt, ...patch, updatedAt: now() };
        db.receipts.set(id, updated);
        return copy(updated);
      },
      async transition(householdId, id, from, patch) {
        // Checked and written synchronously, with no await in between, so no other call interleaves.
        const receipt = owned(db.receipts, householdId, id);
        if (!receipt || receipt.status !== from) return null;
        const updated: Receipt = { ...receipt, ...patch, updatedAt: now() };
        db.receipts.set(id, updated);
        return copy(updated);
      },
      async listWithPhotoUploadedBefore(before) {
        return [...db.receipts.values()].filter((r) => r.storagePath !== null && r.createdAt < before).map(copy);
      },
      async listInStatusCreatedBefore(status, before) {
        return [...db.receipts.values()].filter((r) => r.status === status && r.createdAt < before).map(copy);
      },
      async listFailedWithPhoto() {
        return [...db.receipts.values()].filter((r) => r.status === 'failed' && r.storagePath !== null).map(copy);
      },
    },

    receiptLines: {
      async replaceForReceipt(householdId, receiptId, lines) {
        for (const [id, line] of db.receiptLines) {
          if (line.receiptId === receiptId && line.householdId === householdId) db.receiptLines.delete(id);
        }
        const created = lines.map((line) => ({ ...line, id: randomUUID() }));
        for (const line of created) db.receiptLines.set(line.id, line);
        return created.map(copy);
      },
      async listForReceipt(householdId, receiptId) {
        return [...db.receiptLines.values()]
          .filter((line) => line.householdId === householdId && line.receiptId === receiptId)
          .sort((a, b) => a.position - b.position)
          .map(copy);
      },
    },

    meals: {
      async create(input) {
        const meal: MealSuggestion = { ...input, id: randomUUID(), status: 'pending', ideas: null, createdAt: now(), updatedAt: now() };
        db.meals.set(meal.id, meal);
        return copy(meal);
      },
      async get(householdId, id) {
        const meal = owned(db.meals, householdId, id);
        return meal ? copy(meal) : null;
      },
      async update(householdId, id, patch) {
        const meal = owned(db.meals, householdId, id);
        if (!meal) return null;
        const updated: MealSuggestion = { ...meal, ...copy(patch), updatedAt: now() };
        db.meals.set(id, updated);
        return copy(updated);
      },
    },

    lists: {
      async create(householdId, name) {
        const list: ShoppingList = { id: randomUUID(), householdId, name, createdAt: now() };
        db.lists.set(list.id, list);
        return copy(list);
      },
      async get(householdId, id) {
        const list = owned(db.lists, householdId, id);
        return list ? copy(list) : null;
      },
      async list(householdId) {
        return [...db.lists.values()]
          .filter((list) => list.householdId === householdId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(copy);
      },
    },

    shoppingItems: {
      async create(input) {
        const item: ShoppingItem = { ...input, id: randomUUID(), checked: false, stockCheckResolved: false, createdAt: now() };
        db.shoppingItems.set(item.id, item);
        return copy(item);
      },
      async get(householdId, listId, id) {
        const item = owned(db.shoppingItems, householdId, id);
        return item && item.listId === listId ? copy(item) : null;
      },
      async listForList(householdId, listId) {
        return [...db.shoppingItems.values()]
          .filter((item) => item.householdId === householdId && item.listId === listId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map(copy);
      },
      async update(householdId, listId, id, patch) {
        const item = owned(db.shoppingItems, householdId, id);
        if (!item || item.listId !== listId) return null;
        const updated: ShoppingItem = { ...item, ...patch };
        db.shoppingItems.set(id, updated);
        return copy(updated);
      },
      async delete(householdId, listId, id) {
        const item = owned(db.shoppingItems, householdId, id);
        if (!item || item.listId !== listId) return false;
        return db.shoppingItems.delete(id);
      },
    },

    intents: {
      async add(intent) {
        if (db.intents.some((row) => row.userId === intent.userId && row.plan === intent.plan)) return false;
        db.intents.push({ ...intent, createdAt: now() });
        return true;
      },
      async listForUser(userId) {
        return db.intents.filter((row) => row.userId === userId).map(copy);
      },
    },

    events: {
      async add(event) {
        const row: EventRow = { ...event, id: randomUUID(), createdAt: event.createdAt ?? now() };
        db.events.push(row);
        return copy(row);
      },
      async exists(userId, type) {
        return db.events.some((row) => row.userId === userId && row.type === type);
      },
      async listUntil(until) {
        return db.events.filter((row) => row.createdAt <= until).map(copy);
      },
    },

    aiUsage: {
      async add(row) {
        const created: AiUsageRow = { ...row, id: randomUUID(), createdAt: now() };
        db.aiUsage.push(created);
        return copy(created);
      },
      async listForHousehold(householdId) {
        return db.aiUsage.filter((row) => row.householdId === householdId).map(copy);
      },
    },
  };
}
