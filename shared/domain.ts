/**
 * Deterministic domain rules shared by the API and the web app (NFR9).
 * No AI is involved in anything here.
 */

/** FR2.5: the fixed category list. Labels live in `shared/i18n/ro.ts`. */
export const CATEGORIES = [
  'dairy',
  'meat_fish',
  'fruit_vegetables',
  'bakery',
  'dry_goods',
  'canned',
  'frozen',
  'drinks',
  'sauces_spices',
  'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** FR2.5: storage locations. */
export const LOCATIONS = ['fridge', 'freezer', 'pantry', 'other'] as const;
export type Location = (typeof LOCATIONS)[number];

/** FR2.1: units. */
export const UNITS = ['pcs', 'g', 'kg', 'ml', 'l', 'pack'] as const;
export type Unit = (typeof UNITS)[number];

/** FR2.4: item lifecycle. */
export const ITEM_STATUSES = ['active', 'consumed', 'discarded'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

/** FR3.2: receipt lifecycle. */
export const RECEIPT_STATUSES = [
  'uploaded',
  'processing',
  'ready',
  'failed',
  'confirmed',
  'discarded',
] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

/** FR3.5, R-07: why a receipt failed. Shown through `ro.ts`. */
export const RECEIPT_FAILURE_REASONS = ['extraction_failed', 'no_food_lines', 'stuck'] as const;
export type ReceiptFailureReason = (typeof RECEIPT_FAILURE_REASONS)[number];

/** FR3.1: accepted receipt formats and size limit. */
export const RECEIPT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ReceiptMimeType = (typeof RECEIPT_MIME_TYPES)[number];
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
/**
 * Review R-01: the browser shrinks a receipt photo to these limits before upload, so it
 * fits the synchronous function's body limit (about 6 MB) and the AI image limit. The AI
 * limit (5 MB) applies to the base64-encoded image, which is 4/3 of the photo's size, so the
 * photo itself must stay under 3.5 MB (about 4.67 MB once encoded). The request body may be
 * somewhat larger than the photo (multipart framing, or base64 in a JSON body), so it gets
 * its own limit, still under the platform's. FR3.1's 10 MB stays the limit the user sees.
 */
export const RECEIPT_UPLOAD_MAX_EDGE_PX = 2048;
export const RECEIPT_UPLOAD_MAX_BYTES = 3.5 * 1024 * 1024;
export const RECEIPT_UPLOAD_MAX_BODY_BYTES = 5 * 1024 * 1024;

/** FR5.1: meal request choices. */
export const MEAL_SERVINGS_MIN = 1;
export const MEAL_SERVINGS_MAX = 8;
export const MEAL_TIMES = [15, 30, 60] as const;
export type MealTime = (typeof MEAL_TIMES)[number];
export const MEAL_STATUSES = ['pending', 'ready', 'failed'] as const;
export type MealStatus = (typeof MEAL_STATUSES)[number];
/** FR5.2, FR5.6: fewer usable ideas than this is a failure. */
export const MIN_MEAL_IDEAS = 3;
/** FR5.6: meal-idea time limit. */
export const MEAL_TIMEOUT_MS = 30_000;

/** FR7.1, FR7.2: paid plans that accept an "I'd subscribe" intent. */
export const PLANS = ['premium', 'family'] as const;
export type Plan = (typeof PLANS)[number];

/** FR7.1: plan catalogue. Descriptions are i18n keys. */
export const PLAN_CATALOGUE = [
  { id: 'free', priceMonthlyEur: 0, priceYearlyEur: null },
  { id: 'premium', priceMonthlyEur: 3.99, priceYearlyEur: 39.99 },
  { id: 'family', priceMonthlyEur: 5.99, priceYearlyEur: null },
] as const;
export type PlanId = (typeof PLAN_CATALOGUE)[number]['id'];

/** FR9.1: product events. */
export const EVENT_TYPES = [
  'first_login',
  'food_item_added',
  'food_item_updated',
  'food_item_consumed',
  'receipt_uploaded',
  'receipt_confirmed',
  'recipe_suggestion_generated',
  'recipe_suggestion_used',
  'shopping_list_created',
  'shopping_item_checked',
  'subscription_intent_clicked',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** FR9.2: events that make a user "active" in a period. */
export const ACTIVITY_EVENT_TYPES: readonly EventType[] = [
  'food_item_added',
  'food_item_updated',
  'food_item_consumed',
  'receipt_confirmed',
  'recipe_suggestion_used',
  'shopping_item_checked',
];

/** FR4.1: urgency levels. */
export const URGENCY_LEVELS = ['expired', 'urgent', 'soon', 'ok', 'none'] as const;
export type Urgency = (typeof URGENCY_LEVELS)[number];
/** FR4.1 thresholds in days (A1). */
export const URGENT_MAX_DAYS = 2;
export const SOON_MAX_DAYS = 7;

/** R-08: "today" is computed in this zone. */
export const APP_TIME_ZONE = 'Europe/Bucharest';

/** R-07: a receipt still processing after this long is failed. */
export const RECEIPT_STUCK_MS = 10 * 60 * 1000;
/**
 * Review R-02: a receipt still `uploaded` after this long was never claimed by the
 * background job and will not be, so it is failed as `stuck` too.
 */
export const RECEIPT_NOT_STARTED_MS = 2 * 60 * 1000;
/** FR3.6: photos are deleted after this long at the latest. */
export const RECEIPT_PHOTO_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** R-05: name of the list created when "add missing" finds none. */
export const DEFAULT_SHOPPING_LIST_NAME = 'Lista de cumpărături';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * FR6.2, A4: lower-case, strip diacritics (NFD), collapse whitespace.
 * Used for the shopping-list stock check and the meal "have / missing" split.
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parses a `YYYY-MM-DD` string to a UTC day number, or throws on bad input. */
function toUtcDay(isoDate: string): number {
  const match = ISO_DATE.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const [, year, month, day] = match;
  return Date.UTC(Number(year), Number(month) - 1, Number(day)) / MS_PER_DAY;
}

/** Whole days from `today` to `date` (negative when `date` is in the past). */
export function daysUntil(date: string, today: string): number {
  return toUtcDay(date) - toUtcDay(today);
}

/**
 * FR4.1: urgency of an expiry date relative to `today` (both `YYYY-MM-DD`).
 * expired < 0 days, urgent 0-2, soon 3-7, ok > 7, none without a date.
 */
export function urgencyOf(expiryDate: string | null | undefined, today: string): Urgency {
  if (!expiryDate) {
    return 'none';
  }
  const days = daysUntil(expiryDate, today);
  if (days < 0) return 'expired';
  if (days <= URGENT_MAX_DAYS) return 'urgent';
  if (days <= SOON_MAX_DAYS) return 'soon';
  return 'ok';
}

/** FR4.2: urgency levels that belong in the "use soon" view. */
export function isUseSoon(urgency: Urgency): boolean {
  return urgency === 'expired' || urgency === 'urgent' || urgency === 'soon';
}

/** R-08: today's date (`YYYY-MM-DD`) in Europe/Bucharest. */
export function todayInBucharest(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Adds whole days to a `YYYY-MM-DD` date. */
export function addDays(isoDate: string, days: number): string {
  const date = new Date((toUtcDay(isoDate) + days) * MS_PER_DAY);
  return date.toISOString().slice(0, 10);
}
