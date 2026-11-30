/**
 * Adapter interfaces (NFR7). Business services depend only on these; the composition
 * root (`server/container.ts`) chooses the implementations. Swapping Supabase for RDS,
 * Cognito or S3, or Claude for another model, means writing a new adapter only.
 *
 * Every repository method that takes a record id also takes the household id and only
 * returns or changes the record when both match (FR1.3, NFR4). A record of another
 * household is reported exactly like a missing record (`null` / `false`).
 */
import type { Category, EventType, ItemStatus, Location, Plan, ReceiptFailureReason, ReceiptStatus, Unit, Urgency } from '../shared/domain.ts';
import type {
  AiPurpose,
  AiUsageRow,
  EventRow,
  FoodItem,
  Ingredient,
  MealIdea,
  MealSuggestion,
  Receipt,
  ReceiptLine,
  Session,
  ShoppingItem,
  ShoppingList,
  SubscriptionIntent,
} from '../shared/types.ts';

/** The authenticated caller: every service call acts for one user in one household. */
export interface Actor {
  userId: string;
  householdId: string;
}

// ---------------------------------------------------------------------------
// Repositories
// ---------------------------------------------------------------------------

export interface HouseholdRepository {
  /** Creates a household and makes `userId` its (only) member. */
  createForUser(userId: string): Promise<string>;
  /** The household of a user, or null when the user has none. */
  findForUser(userId: string): Promise<string | null>;
  /** Deletes the household and, by cascade, every record it owns (FR8.2). */
  delete(householdId: string): Promise<void>;
}

export interface ItemFilter {
  status?: ItemStatus;
  category?: Category;
  location?: Location;
}

export type NewFoodItem = Omit<FoodItem, 'id' | 'createdAt' | 'updatedAt'>;
export type FoodItemPatch = Partial<
  Pick<FoodItem, 'name' | 'nameNormalized' | 'category' | 'quantity' | 'unit' | 'expiryDate' | 'location' | 'status'>
>;

export interface FoodItemRepository {
  create(item: NewFoodItem): Promise<FoodItem>;
  get(householdId: string, id: string): Promise<FoodItem | null>;
  list(householdId: string, filter?: ItemFilter): Promise<FoodItem[]>;
  update(householdId: string, id: string, patch: FoodItemPatch): Promise<FoodItem | null>;
  delete(householdId: string, id: string): Promise<boolean>;
  /** Active items whose normalized name is one of `names` (FR5.3, FR6.2). */
  findActiveByNormalizedNames(householdId: string, names: string[]): Promise<FoodItem[]>;
}

export type ReceiptPatch = Partial<Pick<Receipt, 'status' | 'storagePath' | 'failureReason'>>;

export interface ReceiptRepository {
  create(householdId: string): Promise<Receipt>;
  get(householdId: string, id: string): Promise<Receipt | null>;
  update(householdId: string, id: string, patch: ReceiptPatch): Promise<Receipt | null>;
  /**
   * Conditional status change (review R-11): applies `patch` only while the stored status
   * is still `from`, checked and written in one step. Returns the updated receipt, or null
   * when the status no longer matches or the receipt does not exist in this household.
   */
  transition(householdId: string, id: string, from: ReceiptStatus, patch: ReceiptPatch): Promise<Receipt | null>;
  /** System sweep (FR3.6): receipts that still hold a photo and were uploaded before `before`. */
  listWithPhotoUploadedBefore(before: string): Promise<Receipt[]>;
  /** System sweep (R-07): receipts in `status` created before `before`. */
  listInStatusCreatedBefore(status: ReceiptStatus, before: string): Promise<Receipt[]>;
  /**
   * System sweep (R-16, R-18, review R-19): `failed` receipts that still hold a photo, in every
   * household. The filter runs in the store, so the daily cost follows the photos left to delete,
   * not every failed receipt ever stored.
   */
  listFailedWithPhoto(): Promise<Receipt[]>;
}

export type NewReceiptLine = Omit<ReceiptLine, 'id'>;

export interface ReceiptLineRepository {
  replaceForReceipt(householdId: string, receiptId: string, lines: NewReceiptLine[]): Promise<ReceiptLine[]>;
  listForReceipt(householdId: string, receiptId: string): Promise<ReceiptLine[]>;
}

export type MealSuggestionPatch = Partial<Pick<MealSuggestion, 'status' | 'ideas'>>;

export interface MealSuggestionRepository {
  create(input: { householdId: string; servings: number; timeMinutes: number }): Promise<MealSuggestion>;
  get(householdId: string, id: string): Promise<MealSuggestion | null>;
  update(householdId: string, id: string, patch: MealSuggestionPatch): Promise<MealSuggestion | null>;
}

export interface ShoppingListRepository {
  create(householdId: string, name: string): Promise<ShoppingList>;
  get(householdId: string, id: string): Promise<ShoppingList | null>;
  /** Most recent first. */
  list(householdId: string): Promise<ShoppingList[]>;
}

export type NewShoppingItem = Omit<ShoppingItem, 'id' | 'createdAt' | 'checked' | 'stockCheckResolved'>;
export type ShoppingItemPatch = Partial<Pick<ShoppingItem, 'quantity' | 'checked' | 'stockCheckResolved'>>;

export interface ShoppingItemRepository {
  create(item: NewShoppingItem): Promise<ShoppingItem>;
  get(householdId: string, listId: string, id: string): Promise<ShoppingItem | null>;
  listForList(householdId: string, listId: string): Promise<ShoppingItem[]>;
  update(householdId: string, listId: string, id: string, patch: ShoppingItemPatch): Promise<ShoppingItem | null>;
  delete(householdId: string, listId: string, id: string): Promise<boolean>;
}

export interface SubscriptionIntentRepository {
  /** Inserts once per (user, plan); returns false when it already existed (FR7.2). */
  add(intent: Omit<SubscriptionIntent, 'createdAt'>): Promise<boolean>;
  listForUser(userId: string): Promise<SubscriptionIntent[]>;
}

export interface EventRepository {
  add(event: Omit<EventRow, 'id' | 'createdAt'> & { createdAt?: string }): Promise<EventRow>;
  exists(userId: string, type: EventType): Promise<boolean>;
  /** All events created at or before `until` (report input, FR9.2). */
  listUntil(until: string): Promise<EventRow[]>;
}

export interface AiUsageRepository {
  add(row: Omit<AiUsageRow, 'id' | 'createdAt'>): Promise<AiUsageRow>;
  listForHousehold(householdId: string): Promise<AiUsageRow[]>;
}

export interface Repositories {
  households: HouseholdRepository;
  items: FoodItemRepository;
  receipts: ReceiptRepository;
  receiptLines: ReceiptLineRepository;
  meals: MealSuggestionRepository;
  lists: ShoppingListRepository;
  shoppingItems: ShoppingItemRepository;
  intents: SubscriptionIntentRepository;
  events: EventRepository;
  aiUsage: AiUsageRepository;
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export interface AuthUser {
  userId: string;
  email: string;
}

export interface LoginResult extends Session {
  userId: string;
}

/** Thrown by `AuthProvider.login` for a wrong email or password (FR1.1). */
export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid credentials');
    this.name = 'InvalidCredentialsError';
  }
}

/** Passwords are handled only by the provider (NFR5). */
export interface AuthProvider {
  login(email: string, password: string): Promise<LoginResult>;
  refresh(refreshToken: string): Promise<LoginResult>;
  /** The user of a valid access token, or null for an invalid or expired one. */
  verify(accessToken: string): Promise<AuthUser | null>;
  logout(accessToken: string): Promise<void>;
  deleteUser(userId: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// File storage
// ---------------------------------------------------------------------------

export interface StoredFile {
  bytes: Uint8Array;
  contentType: string;
}

/** Private receipt-photo storage (NFR5). Paths are `<householdId>/<receiptId>.<ext>`. */
export interface FileStorage {
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Server-side read for the receipt worker only; never exposed to the browser. */
  read(path: string): Promise<StoredFile>;
  delete(paths: string[]): Promise<void>;
  /** Paths under a prefix (account deletion). */
  list(prefix: string): Promise<string[]>;
  /** Paths stored before `before` (orphan sweep, FR3.6). */
  listOlderThan(before: Date): Promise<string[]>;
}

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------

export interface AiUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/** One line read from a receipt. Values not printed stay null (FR3.3). */
export interface ExtractedLine {
  name: string;
  quantity: number | null;
  unit: string | null;
  price: number | null;
  confidence: number | null;
  suggestedCategory: Category | null;
  isFood: boolean;
}

export interface ReceiptImage {
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64: string;
}

/** NFR8: the only data sent for meal ideas. No ids, names or emails. */
export interface MealIdeasPayload {
  servings: number;
  timeMinutes: number;
  items: Array<{ name: string; quantity: number; unit: Unit; urgency: Urgency }>;
}

/** An idea as a source returns it, before the "have / missing" split. */
export interface RawMealIdea {
  title: string;
  ingredients: Ingredient[];
  steps: string[];
}

export type AiFailureKind = 'refused' | 'truncated' | 'invalid_output' | 'timeout' | 'unavailable' | 'rate_limited' | 'bad_request' | 'auth';

/** Every AI failure surfaces as this error, with a kind and the usage when known. */
export class AiError extends Error {
  constructor(
    readonly kind: AiFailureKind,
    message: string,
    readonly usage: AiUsage | null = null,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

export interface AiProvider {
  readReceipt(image: ReceiptImage): Promise<{ lines: ExtractedLine[]; usage: AiUsage }>;
  generateMealIdeas(payload: MealIdeasPayload): Promise<{ ideas: RawMealIdea[]; usage: AiUsage }>;
}

/** The meal-idea source (NFR7, Q4): AI today, web recipes later. */
export interface RecipeSource {
  suggest(payload: MealIdeasPayload): Promise<{ ideas: RawMealIdea[]; usage: AiUsage | null }>;
}

// ---------------------------------------------------------------------------
// Background jobs
// ---------------------------------------------------------------------------

export interface ReceiptJob {
  receiptId: string;
  householdId: string;
}

export interface MealJob {
  mealId: string;
  householdId: string;
  userId: string;
}

/** Starts long AI work in the background (FR3.2, FR5.6). */
export interface Jobs {
  processReceipt(job: ReceiptJob): Promise<void>;
  generateMeals(job: MealJob): Promise<void>;
}

/** Ideas whose "have / missing" split is done (re-exported for services). */
export type { MealIdea };
