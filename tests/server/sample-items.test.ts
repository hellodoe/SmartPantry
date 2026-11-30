import { describe, expect, it } from 'vitest';
import { sampleItems } from '../../server/services/sample-items.ts';
import { foodItemCreateSchema } from '../../shared/schemas.ts';

/** Whole days from `from` to `to`, both `YYYY-MM-DD`. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

describe('seed sample inventory (FR1.2)', () => {
  const today = '2026-03-10';

  it('gives each seeded household at least 10 items that pass the item schema', () => {
    const items = sampleItems(today);

    expect(items.length).toBeGreaterThanOrEqual(10);
    const invalid = items.filter((item) => !foodItemCreateSchema.safeParse(item).success);
    expect(invalid).toEqual([]);
  });

  it('has some, but not all, items expiring within 7 days of the given day', () => {
    const items = sampleItems(today);

    const expiringSoon = items.filter((item) => {
      if (!item.expiryDate) return false;
      const days = daysBetween(today, item.expiryDate);
      return days >= 0 && days <= 7;
    });
    expect(expiringSoon.length).toBeGreaterThan(0);
    expect(expiringSoon.length).toBeLessThan(items.length);
  });

  it('dates every expiry relative to the given day, across a year boundary', () => {
    const base = sampleItems(today);
    const later = sampleItems('2026-12-30');

    const milk = later.find((item) => item.name === 'Lapte');
    expect(milk?.expiryDate).toBe('2027-01-01');
    later.forEach((item, index) => {
      const original = base[index]!;
      if (original.expiryDate === null) expect(item.expiryDate).toBeNull();
      else expect(daysBetween('2026-12-30', item.expiryDate!)).toBe(daysBetween(today, original.expiryDate!));
    });
  });
});
