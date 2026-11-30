import { describe, expect, it } from 'vitest';
import { computePilotReport } from '../../server/services/report.ts';
import type { EventType } from '../../shared/domain.ts';
import { t } from '../../shared/i18n/ro.ts';
import type { EventRow } from '../../shared/types.ts';
import { createFixture, JPEG_BYTES } from './fixtures.ts';

describe('plans', () => {
  it('lists Free, Premium at 3.99 EUR/month or 39.99 EUR/year, and Family at 5.99 EUR/month, with no checkout (FR7.1)', async () => {
    const { services } = await createFixture();

    expect(services.plans.catalogue()).toEqual([
      { id: 'free', priceMonthlyEur: 0, priceYearlyEur: null },
      { id: 'premium', priceMonthlyEur: 3.99, priceYearlyEur: 39.99 },
      { id: 'family', priceMonthlyEur: 5.99, priceYearlyEur: null },
    ]);
    // No checkout or payment: the plan service exposes only the catalogue and the intent.
    expect(Object.keys(services.plans).sort()).toEqual(['catalogue', 'registerIntent']);
    // Each plan has a short description of what it includes.
    for (const plan of services.plans.catalogue()) {
      expect(t(`plans.${plan.id}.name`).length).toBeGreaterThan(0);
      expect(t(`plans.${plan.id}.description`).length).toBeGreaterThan(0);
    }
  });

  it('counts repeated "I\'d subscribe" clicks once per user and plan (FR7.2)', async () => {
    const { services, a, repos } = await createFixture();

    expect(await services.plans.registerIntent(a.actor, 'premium')).toEqual({ recorded: true });
    expect(await services.plans.registerIntent(a.actor, 'premium')).toEqual({ recorded: false });
    await services.plans.registerIntent(a.actor, 'family');

    expect((await repos.intents.listForUser(a.actor.userId)).map((row) => row.plan).sort()).toEqual(['family', 'premium']);
    const clicks = (await repos.events.listUntil('9999-12-31')).filter((e) => e.type === 'subscription_intent_clicked');
    expect(clicks).toHaveLength(2);
  });
});

describe('account deletion', () => {
  it('removes the household data, the photos and the auth user, and leaves others alone (FR8.2)', async () => {
    const { services, a, b, repos, storage, auth } = await createFixture();
    await services.receipts.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
    await services.receipts.upload(b.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
    await services.shopping.createList(a.actor, 'Lista');

    await services.account.deleteAccount(a.actor);

    expect(auth.hasUser(a.actor.userId)).toBe(false);
    await expect(auth.login(a.email, a.password)).rejects.toThrow();
    expect(await repos.households.findForUser(a.actor.userId)).toBeNull();
    expect(await repos.items.list(a.actor.householdId)).toEqual([]);
    expect(await repos.lists.list(a.actor.householdId)).toEqual([]);
    expect(storage.paths().every((path) => path.startsWith(`${b.actor.householdId}/`))).toBe(true);
    expect(storage.paths()).toHaveLength(1);
    expect(await repos.items.list(b.actor.householdId)).toHaveLength(2);
  });
});

describe('pilot report (FR9.2)', () => {
  const row = (userId: string, type: EventType, createdAt: string): EventRow => ({
    id: `${userId}-${type}-${createdAt}`,
    householdId: `hh-${userId}`,
    userId,
    type,
    createdAt,
  });

  it('computes logins, weekly activity, 14-day retention, intents and time to first value', () => {
    const events: EventRow[] = [
      row('u1', 'first_login', '2026-03-01T10:00:00.000Z'),
      row('u1', 'food_item_added', '2026-03-01T10:04:00.000Z'),
      row('u1', 'shopping_item_checked', '2026-03-10T09:00:00.000Z'),
      row('u1', 'subscription_intent_clicked', '2026-03-05T09:00:00.000Z'),
      // u2 only has seeded items (which log no event): no first value, not active later.
      row('u2', 'first_login', '2026-03-02T08:00:00.000Z'),
      row('u2', 'receipt_uploaded', '2026-03-03T08:00:00.000Z'),
      // u3 logs in after the range ends and is ignored.
      row('u3', 'first_login', '2026-04-01T08:00:00.000Z'),
    ];

    const report = computePilotReport(events, { from: '2026-03-01T00:00:00.000Z', to: '2026-03-20T00:00:00.000Z' });

    expect(report.loggedInUsers).toBe(2);
    expect(report.weeklyActive.map((week) => week.activeUsers)).toEqual([1, 1, 0]);
    expect(report.retention).toEqual({ eligibleUsers: 2, activeInSecondWeek: 1, share: 0.5 });
    expect(report.intentUsers).toBe(1);
    expect(report.timeToFirstValue).toEqual([
      { userId: 'u1', minutes: 4 },
      { userId: 'u2', minutes: null },
    ]);
  });
});
