/**
 * Record shapes shared by the API and the web app. They mirror the tables in
 * `supabase/migrations/0001_init.sql` (camelCase here, snake_case there).
 * Dates are ISO strings: `YYYY-MM-DD` for expiry dates, full ISO timestamps elsewhere.
 */
import type {
  Category,
  EventType,
  ItemStatus,
  Location,
  MealStatus,
  Plan,
  ReceiptFailureReason,
  ReceiptStatus,
  Unit,
} from './domain.ts';

export interface FoodItem {
  id: string;
  householdId: string;
  name: string;
  nameNormalized: string;
  category: Category;
  quantity: number;
  unit: Unit;
  expiryDate: string | null;
  location: Location | null;
  status: ItemStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Receipt {
  id: string;
  householdId: string;
  status: ReceiptStatus;
  storagePath: string | null;
  failureReason: ReceiptFailureReason | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptLine {
  id: string;
  receiptId: string;
  householdId: string;
  position: number;
  name: string;
  quantity: number | null;
  unit: string | null;
  price: number | null;
  confidence: number | null;
  suggestedCategory: Category | null;
}

export interface Ingredient {
  name: string;
  quantity: number | null;
  unit: string | null;
}

/** FR5.3: an idea with its ingredients split into "you have" and "missing". */
export interface MealIdea {
  title: string;
  ingredients: { have: Ingredient[]; missing: Ingredient[] };
  steps: string[];
}

export interface MealSuggestion {
  id: string;
  householdId: string;
  servings: number;
  timeMinutes: number;
  status: MealStatus;
  ideas: MealIdea[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingList {
  id: string;
  householdId: string;
  name: string;
  createdAt: string;
}

export interface ShoppingItem {
  id: string;
  listId: string;
  householdId: string;
  name: string;
  nameNormalized: string;
  quantity: number | null;
  unit: string | null;
  checked: boolean;
  stockCheckResolved: boolean;
  createdAt: string;
}

/** FR6.2: what the inventory already holds for a shopping item. */
export interface AtHome {
  quantity: number;
  unit: Unit;
}

/** A shopping item as the API returns it, with the stock check computed on read. */
export interface ShoppingItemView extends ShoppingItem {
  atHome: AtHome[] | null;
}

export interface ShoppingListView extends ShoppingList {
  items: ShoppingItemView[];
}

export interface SubscriptionIntent {
  userId: string;
  householdId: string;
  plan: Plan;
  createdAt: string;
}

export interface EventRow {
  id: string;
  householdId: string;
  userId: string;
  type: EventType;
  createdAt: string;
}

export type AiPurpose = 'receipt' | 'meal_ideas';

export interface AiUsageRow {
  id: string;
  householdId: string;
  purpose: AiPurpose;
  model: string;
  inputTokens: number;
  outputTokens: number;
  createdAt: string;
}

/** Login / refresh response body. */
export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}
