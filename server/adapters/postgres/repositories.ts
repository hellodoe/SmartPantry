/**
 * Postgres `Repositories` over the `postgres` driver (`DATABASE_URL`). Every query that
 * takes a record id also filters by `household_id` (FR1.3, NFR4). Household deletion
 * relies on the schema's ON DELETE CASCADE (FR8.2).
 *
 * Works with a pool (`postgres(url)`) or a transaction (`sql.begin(tx => ...)`), so the
 * test suite can roll everything back.
 */
import type postgres from 'postgres';
import type { Category, EventType, ItemStatus, Location, MealStatus, Plan, ReceiptFailureReason, ReceiptStatus, Unit } from '../../../shared/domain.ts';
import type {
  AiPurpose,
  AiUsageRow,
  EventRow,
  FoodItem,
  MealIdea,
  MealSuggestion,
  Receipt,
  ReceiptLine,
  ShoppingItem,
  ShoppingList,
  SubscriptionIntent,
} from '../../../shared/types.ts';
import type { Repositories } from '../../ports.ts';

type Db = postgres.ISql;
type Row = Record<string, unknown>;

const iso = (value: unknown): string => new Date(value as string | Date).toISOString();
const num = (value: unknown): number => Number(value);
const numOrNull = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const strOrNull = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

function toItem(row: Row): FoodItem {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    name: String(row.name),
    nameNormalized: String(row.name_normalized),
    category: row.category as Category,
    quantity: num(row.quantity),
    unit: row.unit as Unit,
    expiryDate: strOrNull(row.expiry_date),
    location: (row.location as Location | null) ?? null,
    status: row.status as ItemStatus,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function toReceipt(row: Row): Receipt {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    status: row.status as ReceiptStatus,
    storagePath: strOrNull(row.storage_path),
    failureReason: (row.failure_reason as ReceiptFailureReason | null) ?? null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function toLine(row: Row): ReceiptLine {
  return {
    id: String(row.id),
    receiptId: String(row.receipt_id),
    householdId: String(row.household_id),
    position: num(row.position),
    name: String(row.name),
    quantity: numOrNull(row.quantity),
    unit: strOrNull(row.unit),
    price: numOrNull(row.price),
    confidence: numOrNull(row.confidence),
    suggestedCategory: (row.suggested_category as Category | null) ?? null,
  };
}

function toMeal(row: Row): MealSuggestion {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    servings: num(row.servings),
    timeMinutes: num(row.time_minutes),
    status: row.status as MealStatus,
    ideas: (row.ideas as MealIdea[] | null) ?? null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function toList(row: Row): ShoppingList {
  return { id: String(row.id), householdId: String(row.household_id), name: String(row.name), createdAt: iso(row.created_at) };
}

function toShoppingItem(row: Row): ShoppingItem {
  return {
    id: String(row.id),
    listId: String(row.list_id),
    householdId: String(row.household_id),
    name: String(row.name),
    nameNormalized: String(row.name_normalized),
    quantity: numOrNull(row.quantity),
    unit: strOrNull(row.unit),
    checked: Boolean(row.checked),
    stockCheckResolved: Boolean(row.stock_check_resolved),
    createdAt: iso(row.created_at),
  };
}

function toIntent(row: Row): SubscriptionIntent {
  return { userId: String(row.user_id), householdId: String(row.household_id), plan: row.plan as Plan, createdAt: iso(row.created_at) };
}

function toEvent(row: Row): EventRow {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    userId: String(row.user_id),
    type: row.type as EventType,
    createdAt: iso(row.created_at),
  };
}

function toUsage(row: Row): AiUsageRow {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    purpose: row.purpose as AiPurpose,
    model: String(row.model),
    inputTokens: num(row.input_tokens),
    outputTokens: num(row.output_tokens),
    createdAt: iso(row.created_at),
  };
}

const first = <T>(rows: readonly Row[], map: (row: Row) => T): T | null => (rows[0] ? map(rows[0]) : null);

/** Builds the repositories over a pool or a transaction. */
export function createPgRepositories(sql: Db): Repositories {
  const ITEM = sql`id, household_id, name, name_normalized, category, quantity, unit,
    expiry_date::text as expiry_date, location, status, created_at, updated_at`;

  return {
    households: {
      async createForUser(userId) {
        const [household] = await sql`insert into households default values returning id`;
        const householdId = String(household!.id);
        await sql`insert into household_members (user_id, household_id) values (${userId}, ${householdId})`;
        return householdId;
      },
      async findForUser(userId) {
        const rows = await sql`select household_id from household_members where user_id = ${userId}`;
        return rows[0] ? String(rows[0].household_id) : null;
      },
      async delete(householdId) {
        await sql`delete from households where id = ${householdId}`;
      },
    },

    items: {
      async create(item) {
        const rows = await sql`
          insert into food_items (household_id, name, name_normalized, category, quantity, unit, expiry_date, location, status)
          values (${item.householdId}, ${item.name}, ${item.nameNormalized}, ${item.category}, ${item.quantity},
                  ${item.unit}, ${item.expiryDate}, ${item.location}, ${item.status})
          returning ${ITEM}`;
        return toItem(rows[0]!);
      },
      async get(householdId, id) {
        const rows = await sql`select ${ITEM} from food_items where id = ${id} and household_id = ${householdId}`;
        return first(rows, toItem);
      },
      async list(householdId, filter = {}) {
        const rows = await sql`
          select ${ITEM} from food_items
          where household_id = ${householdId}
            and (${filter.status ?? null}::text is null or status = ${filter.status ?? null})
            and (${filter.category ?? null}::text is null or category = ${filter.category ?? null})
            and (${filter.location ?? null}::text is null or location = ${filter.location ?? null})
          order by created_at desc`;
        return rows.map(toItem);
      },
      async update(householdId, id, patch) {
        const current = await this.get(householdId, id);
        if (!current) return null;
        const next = { ...current, ...patch };
        const rows = await sql`
          update food_items set
            name = ${next.name}, name_normalized = ${next.nameNormalized}, category = ${next.category},
            quantity = ${next.quantity}, unit = ${next.unit}, expiry_date = ${next.expiryDate},
            location = ${next.location}, status = ${next.status}, updated_at = now()
          where id = ${id} and household_id = ${householdId}
          returning ${ITEM}`;
        return first(rows, toItem);
      },
      async delete(householdId, id) {
        const rows = await sql`delete from food_items where id = ${id} and household_id = ${householdId} returning id`;
        return rows.length > 0;
      },
      async findActiveByNormalizedNames(householdId, names) {
        if (names.length === 0) return [];
        const rows = await sql`
          select ${ITEM} from food_items
          where household_id = ${householdId} and status = 'active' and name_normalized = any(${names}::text[])`;
        return rows.map(toItem);
      },
    },

    receipts: {
      async create(householdId) {
        const rows = await sql`insert into receipts (household_id) values (${householdId}) returning *`;
        return toReceipt(rows[0]!);
      },
      async get(householdId, id) {
        const rows = await sql`select * from receipts where id = ${id} and household_id = ${householdId}`;
        return first(rows, toReceipt);
      },
      async update(householdId, id, patch) {
        const current = await this.get(householdId, id);
        if (!current) return null;
        const next = { ...current, ...patch };
        const rows = await sql`
          update receipts set status = ${next.status}, storage_path = ${next.storagePath},
            failure_reason = ${next.failureReason}, updated_at = now()
          where id = ${id} and household_id = ${householdId}
          returning *`;
        return first(rows, toReceipt);
      },
      async transition(householdId, id, from, patch) {
        // One statement: the status check and the write cannot be split by another writer (R-11).
        // A field absent from `patch` keeps its stored value; one present (even as null) is written.
        const setStatus = patch.status !== undefined;
        const setPath = patch.storagePath !== undefined;
        const setReason = patch.failureReason !== undefined;
        const rows = await sql`
          update receipts set
            status = case when ${setStatus}::boolean then ${patch.status ?? null}::text else status end,
            storage_path = case when ${setPath}::boolean then ${patch.storagePath ?? null}::text else storage_path end,
            failure_reason = case when ${setReason}::boolean then ${patch.failureReason ?? null}::text else failure_reason end,
            updated_at = now()
          where id = ${id} and household_id = ${householdId} and status = ${from}
          returning *`;
        return first(rows, toReceipt);
      },
      async listWithPhotoUploadedBefore(before) {
        const rows = await sql`select * from receipts where storage_path is not null and created_at < ${before}`;
        return rows.map(toReceipt);
      },
      async listInStatusCreatedBefore(status, before) {
        const rows = await sql`select * from receipts where status = ${status} and created_at < ${before}`;
        return rows.map(toReceipt);
      },
      async listFailedWithPhoto() {
        // R-19: filtered in SQL. No index serves it, so this scans `receipts` once a day; fine at pilot volume.
        const rows = await sql`select * from receipts where status = 'failed' and storage_path is not null`;
        return rows.map(toReceipt);
      },
    },

    receiptLines: {
      async replaceForReceipt(householdId, receiptId, lines) {
        await sql`delete from receipt_lines where receipt_id = ${receiptId} and household_id = ${householdId}`;
        const created: ReceiptLine[] = [];
        for (const line of lines) {
          const rows = await sql`
            insert into receipt_lines (receipt_id, household_id, position, name, quantity, unit, price, confidence, suggested_category)
            values (${receiptId}, ${householdId}, ${line.position}, ${line.name}, ${line.quantity}, ${line.unit},
                    ${line.price}, ${line.confidence}, ${line.suggestedCategory})
            returning *`;
          created.push(toLine(rows[0]!));
        }
        return created;
      },
      async listForReceipt(householdId, receiptId) {
        const rows = await sql`
          select * from receipt_lines where receipt_id = ${receiptId} and household_id = ${householdId} order by position`;
        return rows.map(toLine);
      },
    },

    meals: {
      async create(input) {
        const rows = await sql`
          insert into meal_suggestions (household_id, servings, time_minutes)
          values (${input.householdId}, ${input.servings}, ${input.timeMinutes}) returning *`;
        return toMeal(rows[0]!);
      },
      async get(householdId, id) {
        const rows = await sql`select * from meal_suggestions where id = ${id} and household_id = ${householdId}`;
        return first(rows, toMeal);
      },
      async update(householdId, id, patch) {
        const current = await this.get(householdId, id);
        if (!current) return null;
        const next = { ...current, ...patch };
        const ideas = next.ideas === null ? null : sql.json(next.ideas as unknown as postgres.JSONValue);
        const rows = await sql`
          update meal_suggestions set status = ${next.status}, ideas = ${ideas}, updated_at = now()
          where id = ${id} and household_id = ${householdId} returning *`;
        return first(rows, toMeal);
      },
    },

    lists: {
      async create(householdId, name) {
        const rows = await sql`insert into shopping_lists (household_id, name) values (${householdId}, ${name}) returning *`;
        return toList(rows[0]!);
      },
      async get(householdId, id) {
        const rows = await sql`select * from shopping_lists where id = ${id} and household_id = ${householdId}`;
        return first(rows, toList);
      },
      async list(householdId) {
        const rows = await sql`select * from shopping_lists where household_id = ${householdId} order by created_at desc`;
        return rows.map(toList);
      },
    },

    shoppingItems: {
      async create(item) {
        const rows = await sql`
          insert into shopping_items (list_id, household_id, name, name_normalized, quantity, unit)
          values (${item.listId}, ${item.householdId}, ${item.name}, ${item.nameNormalized}, ${item.quantity}, ${item.unit})
          returning *`;
        return toShoppingItem(rows[0]!);
      },
      async get(householdId, listId, id) {
        const rows = await sql`
          select * from shopping_items where id = ${id} and list_id = ${listId} and household_id = ${householdId}`;
        return first(rows, toShoppingItem);
      },
      async listForList(householdId, listId) {
        const rows = await sql`
          select * from shopping_items where list_id = ${listId} and household_id = ${householdId} order by created_at`;
        return rows.map(toShoppingItem);
      },
      async update(householdId, listId, id, patch) {
        const current = await this.get(householdId, listId, id);
        if (!current) return null;
        const next = { ...current, ...patch };
        const rows = await sql`
          update shopping_items set quantity = ${next.quantity}, checked = ${next.checked},
            stock_check_resolved = ${next.stockCheckResolved}
          where id = ${id} and list_id = ${listId} and household_id = ${householdId} returning *`;
        return first(rows, toShoppingItem);
      },
      async delete(householdId, listId, id) {
        const rows = await sql`
          delete from shopping_items where id = ${id} and list_id = ${listId} and household_id = ${householdId} returning id`;
        return rows.length > 0;
      },
    },

    intents: {
      async add(intent) {
        const rows = await sql`
          insert into subscription_intents (user_id, household_id, plan)
          values (${intent.userId}, ${intent.householdId}, ${intent.plan})
          on conflict (user_id, plan) do nothing returning user_id`;
        return rows.length > 0;
      },
      async listForUser(userId) {
        const rows = await sql`select * from subscription_intents where user_id = ${userId}`;
        return rows.map(toIntent);
      },
    },

    events: {
      async add(event) {
        const rows = await sql`
          insert into events (household_id, user_id, type, created_at)
          values (${event.householdId}, ${event.userId}, ${event.type}, ${event.createdAt ?? new Date().toISOString()})
          returning *`;
        return toEvent(rows[0]!);
      },
      async exists(userId, type) {
        const rows = await sql`select 1 from events where user_id = ${userId} and type = ${type} limit 1`;
        return rows.length > 0;
      },
      async listUntil(until) {
        const rows = await sql`select * from events where created_at <= ${until} order by created_at`;
        return rows.map(toEvent);
      },
    },

    aiUsage: {
      async add(row) {
        const rows = await sql`
          insert into ai_usage (household_id, purpose, model, input_tokens, output_tokens)
          values (${row.householdId}, ${row.purpose}, ${row.model}, ${row.inputTokens}, ${row.outputTokens})
          returning *`;
        return toUsage(rows[0]!);
      },
      async listForHousehold(householdId) {
        const rows = await sql`select * from ai_usage where household_id = ${householdId} order by created_at`;
        return rows.map(toUsage);
      },
    },
  };
}
