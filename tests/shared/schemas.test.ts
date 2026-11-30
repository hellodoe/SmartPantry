import { describe, expect, it } from 'vitest';
import {
  fieldErrors,
  foodItemCreateSchema,
  mealRequestSchema,
  receiptUploadSchema,
} from '../../shared/schemas.ts';
import { t } from '../../shared/i18n/ro.ts';
import { RECEIPT_MAX_BYTES } from '../../shared/domain.ts';

const validItem = { name: 'Lapte', category: 'dairy', quantity: 1, unit: 'l' } as const;

function errorsFor(input: unknown): Record<string, string> {
  const result = foodItemCreateSchema.safeParse(input);
  return result.success ? {} : fieldErrors(result.error, input);
}

describe('foodItemCreateSchema (FR2.1)', () => {
  it('accepts names of 1 and 100 characters and rejects 0 and 101', () => {
    expect(foodItemCreateSchema.safeParse({ ...validItem, name: 'a' }).success).toBe(true);
    expect(foodItemCreateSchema.safeParse({ ...validItem, name: 'a'.repeat(100) }).success).toBe(true);
    expect(errorsFor({ ...validItem, name: '' })).toEqual({ name: t('validation.nameLength') });
    expect(errorsFor({ ...validItem, name: 'a'.repeat(101) })).toEqual({
      name: t('validation.nameLength'),
    });
  });

  it('rejects a quantity of zero or below with a Romanian field message', () => {
    expect(errorsFor({ ...validItem, quantity: 0 })).toEqual({
      quantity: t('validation.quantityPositive'),
    });
    expect(errorsFor({ ...validItem, quantity: -2 })).toEqual({
      quantity: t('validation.quantityPositive'),
    });
  });

  it('rejects an unknown unit and reports a missing category as required', () => {
    expect(errorsFor({ ...validItem, unit: 'cup' })).toEqual({ unit: t('validation.unit') });
    const { category: _omitted, ...withoutCategory } = validItem;
    expect(errorsFor(withoutCategory)).toEqual({ category: t('validation.required') });
  });
});

describe('receiptUploadSchema (FR3.1)', () => {
  it('accepts JPEG, PNG and WebP up to 10 MB', () => {
    for (const mediaType of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(receiptUploadSchema.safeParse({ mediaType, sizeBytes: RECEIPT_MAX_BYTES }).success).toBe(
        true,
      );
    }
  });

  it('rejects other formats and files over 10 MB', () => {
    const pdf = receiptUploadSchema.safeParse({ mediaType: 'application/pdf', sizeBytes: 1000 });
    expect(pdf.success).toBe(false);
    expect(pdf.error?.issues[0]?.message).toBe(t('validation.receiptType'));
    const big = receiptUploadSchema.safeParse({ mediaType: 'image/png', sizeBytes: RECEIPT_MAX_BYTES + 1 });
    expect(big.success).toBe(false);
    expect(big.error?.issues[0]?.message).toBe(t('validation.receiptSize'));
  });
});

describe('mealRequestSchema (FR5.1)', () => {
  it('accepts 1-8 servings and 15, 30 or 60 minutes only', () => {
    expect(mealRequestSchema.safeParse({ servings: 1, timeMinutes: 15 }).success).toBe(true);
    expect(mealRequestSchema.safeParse({ servings: 8, timeMinutes: 60 }).success).toBe(true);
    expect(mealRequestSchema.safeParse({ servings: 0, timeMinutes: 30 }).success).toBe(false);
    expect(mealRequestSchema.safeParse({ servings: 9, timeMinutes: 30 }).success).toBe(false);
    expect(mealRequestSchema.safeParse({ servings: 2, timeMinutes: 45 }).success).toBe(false);
  });
});
