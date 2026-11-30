/**
 * zod schemas for every API input (NFR5). The API validates each request body with
 * these; the web app reuses them for client-side hints. Messages come from `ro.ts`.
 */
import { z } from 'zod';
import {
  CATEGORIES,
  LOCATIONS,
  MEAL_SERVINGS_MAX,
  MEAL_SERVINGS_MIN,
  PLANS,
  RECEIPT_MAX_BYTES,
  RECEIPT_MIME_TYPES,
  UNITS,
} from './domain.ts';
import { ro, t } from './i18n/ro.ts';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const itemName = z
  .string(t('validation.nameLength'))
  .trim()
  .min(1, t('validation.nameLength'))
  .max(100, t('validation.nameLength'));

const positiveQuantity = z
  .number(t('validation.quantityPositive'))
  .gt(0, t('validation.quantityPositive'));

const isoDate = z
  .string(t('validation.date'))
  .regex(ISO_DATE, t('validation.date'))
  .refine(isRealDate, t('validation.date'));

const category = z.enum(CATEGORIES, { error: t('validation.category') });
const unit = z.enum(UNITS, { error: t('validation.unit') });
const location = z.enum(LOCATIONS, { error: t('validation.location') });

/** FR2.1: manual item creation. */
export const foodItemCreateSchema = z.object({
  name: itemName,
  category,
  quantity: positiveQuantity,
  unit,
  expiryDate: isoDate.nullable().optional(),
  location: location.nullable().optional(),
});
export type FoodItemCreateInput = z.infer<typeof foodItemCreateSchema>;

/** FR2.3: edit any field. */
export const foodItemUpdateSchema = foodItemCreateSchema.partial();
export type FoodItemUpdateInput = z.infer<typeof foodItemUpdateSchema>;

/** FR2.4, R-06: "used partly". The upper bound is checked against the stored quantity. */
export const useItemSchema = z.object({ quantity: positiveQuantity });
export type UseItemInput = z.infer<typeof useItemSchema>;

/** FR3.1: receipt file metadata, checked before anything is stored. */
export const receiptUploadSchema = z.object({
  mediaType: z.enum(RECEIPT_MIME_TYPES, { error: t('validation.receiptType') }),
  sizeBytes: z
    .number()
    .int()
    .positive(t('validation.receiptSize'))
    .max(RECEIPT_MAX_BYTES, t('validation.receiptSize')),
});
export type ReceiptUploadInput = z.infer<typeof receiptUploadSchema>;

/** FR3.1: JSON upload body (base64 image). */
export const receiptUploadBodySchema = z.object({
  mediaType: z.string(t('validation.receiptType')),
  data: z.string(t('validation.required')).min(1, t('validation.required')),
});

/** FR3.4: the lines the user keeps on the review screen become items. */
export const receiptConfirmSchema = z.object({
  lines: z.array(foodItemCreateSchema, t('validation.lines')).min(1, t('validation.lines')),
});
export type ReceiptConfirmInput = z.infer<typeof receiptConfirmSchema>;

/** FR5.1: meal request. */
export const mealRequestSchema = z.object({
  servings: z
    .number(t('validation.servings'))
    .int(t('validation.servings'))
    .min(MEAL_SERVINGS_MIN, t('validation.servings'))
    .max(MEAL_SERVINGS_MAX, t('validation.servings')),
  timeMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)], {
    error: t('validation.time'),
  }),
});
export type MealRequestInput = z.infer<typeof mealRequestSchema>;

/** FR5.4, R-05: add an idea's missing ingredients to a chosen or default list. */
export const addMissingSchema = z.object({
  ideaIndex: z.number(t('validation.invalid')).int().min(0, t('validation.invalid')),
  listId: z.uuid(t('validation.invalid')).optional(),
});
export type AddMissingInput = z.infer<typeof addMissingSchema>;

/** FR6.1: create a list. */
export const shoppingListCreateSchema = z.object({ name: itemName });
export type ShoppingListCreateInput = z.infer<typeof shoppingListCreateSchema>;

/** FR6.1: add an item to a list. */
export const shoppingItemCreateSchema = z.object({
  name: itemName,
  quantity: positiveQuantity.nullable().optional(),
  unit: unit.nullable().optional(),
});
export type ShoppingItemCreateInput = z.infer<typeof shoppingItemCreateSchema>;

/** FR6.3, FR6.4: check/uncheck, keep, or reduce the quantity. */
export const shoppingItemPatchSchema = z
  .object({
    checked: z.boolean(t('validation.invalid')).optional(),
    keep: z.literal(true, { error: t('validation.invalid') }).optional(),
    quantity: positiveQuantity.optional(),
  })
  .refine(
    (value) => value.checked !== undefined || value.keep !== undefined || value.quantity !== undefined,
    t('validation.required'),
  );
export type ShoppingItemPatchInput = z.infer<typeof shoppingItemPatchSchema>;

/** FR7.2: plan path parameter. */
export const planSchema = z.enum(PLANS, { error: t('validation.plan') });

/** FR8.2: typed confirmation before account deletion. */
export const deleteAccountSchema = z.object({
  confirmation: z.literal(ro['account.deleteWord'], { error: t('validation.deleteConfirm') }),
});

/** FR1.1: login. */
export const loginSchema = z.object({
  email: z.email(t('validation.email')),
  password: z.string(t('validation.required')).min(1, t('validation.required')),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string(t('validation.required')).min(1, t('validation.required')),
});

/** Item list filters (FR2.2). */
export const itemFilterSchema = z.object({
  category: category.optional(),
  location: location.optional(),
});

const KNOWN_MESSAGES = new Set<string>(Object.values(ro));

function valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
  let current: unknown = input;
  for (const key of path) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<PropertyKey, unknown>)[key];
  }
  return current;
}

/**
 * Turns a zod error into `{ field: message }` with Romanian messages (NFR5).
 * A field missing from the input reports "required"; an unknown message falls back to
 * a generic "invalid" so no English library text reaches the user.
 */
export function fieldErrors(error: z.ZodError, input: unknown): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path.length > 0 ? issue.path.map(String).join('.') : '_';
    if (fields[field]) continue;
    if (issue.path.length > 0 && valueAt(input, issue.path) === undefined) {
      fields[field] = t('validation.required');
    } else if (KNOWN_MESSAGES.has(issue.message)) {
      fields[field] = issue.message;
    } else {
      fields[field] = t('validation.invalid');
    }
  }
  return fields;
}
