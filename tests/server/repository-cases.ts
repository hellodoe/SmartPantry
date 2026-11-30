/**
 * Repository contract cases shared by the in-memory and the Postgres suites, so both
 * adapters are held to the same behaviour (NFR7).
 */
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { normalizeName } from '../../shared/domain.ts';
import type { NewFoodItem, Repositories } from '../../server/ports.ts';

function newItem(householdId: string, name: string, overrides: Partial<NewFoodItem> = {}): NewFoodItem {
  return {
    householdId,
    name,
    nameNormalized: normalizeName(name),
    category: 'dairy',
    quantity: 1,
    unit: 'l',
    expiryDate: null,
    location: 'fridge',
    status: 'active',
    ...overrides,
  };
}

/** Create, read, filter, update and delete an item within one household. */
export async function itemCrudCase(repos: Repositories): Promise<void> {
  const household = await repos.households.createForUser(randomUUID());

  const milk = await repos.items.create(newItem(household, 'Lapte', { expiryDate: '2026-03-12' }));
  await repos.items.create(newItem(household, 'Mere', { category: 'fruit_vegetables', unit: 'kg', location: 'pantry' }));

  expect(await repos.items.get(household, milk.id)).toMatchObject({ name: 'Lapte', expiryDate: '2026-03-12', quantity: 1 });
  expect((await repos.items.list(household, { location: 'pantry' })).map((item) => item.name)).toEqual(['Mere']);

  const updated = await repos.items.update(household, milk.id, { quantity: 0.5, status: 'active' });
  expect(updated?.quantity).toBe(0.5);

  expect(await repos.items.delete(household, milk.id)).toBe(true);
  expect(await repos.items.get(household, milk.id)).toBeNull();
}

/** FR1.3: another household's id behaves exactly like a missing record. */
export async function crossHouseholdCase(repos: Repositories): Promise<void> {
  const householdA = await repos.households.createForUser(randomUUID());
  const householdB = await repos.households.createForUser(randomUUID());
  const item = await repos.items.create(newItem(householdA, 'Brânză'));
  const receipt = await repos.receipts.create(householdA);
  const list = await repos.lists.create(householdA, 'Lista A');

  expect(await repos.items.get(householdB, item.id)).toBeNull();
  expect(await repos.items.update(householdB, item.id, { quantity: 9 })).toBeNull();
  expect(await repos.items.delete(householdB, item.id)).toBe(false);
  expect(await repos.receipts.get(householdB, receipt.id)).toBeNull();
  expect(await repos.lists.get(householdB, list.id)).toBeNull();
  expect(await repos.items.list(householdB)).toEqual([]);

  expect((await repos.items.get(householdA, item.id))?.quantity).toBe(1);
}

/** R-11: `transition` applies its patch only from the matching status, and only in the owning household. */
export async function receiptTransitionCase(repos: Repositories): Promise<void> {
  const householdA = await repos.households.createForUser(randomUUID());
  const householdB = await repos.households.createForUser(randomUUID());
  const created = await repos.receipts.create(householdA);
  await repos.receipts.update(householdA, created.id, { storagePath: `${householdA}/${created.id}.jpg` });

  // Wrong status: nothing changes.
  expect(await repos.receipts.transition(householdA, created.id, 'processing', { status: 'ready' })).toBeNull();
  expect(await repos.receipts.get(householdA, created.id)).toMatchObject({ status: 'uploaded' });

  // Another household's id: nothing changes.
  expect(await repos.receipts.transition(householdB, created.id, 'uploaded', { status: 'processing' })).toBeNull();

  // Matching status: the patch applies, and fields absent from the patch keep their values.
  const claimed = await repos.receipts.transition(householdA, created.id, 'uploaded', { status: 'processing' });
  expect(claimed).toMatchObject({ status: 'processing', storagePath: `${householdA}/${created.id}.jpg`, failureReason: null });

  // A null in the patch is written.
  const failed = await repos.receipts.transition(householdA, created.id, 'processing', {
    status: 'failed',
    failureReason: 'stuck',
    storagePath: null,
  });
  expect(failed).toMatchObject({ status: 'failed', failureReason: 'stuck', storagePath: null });

  // The old status no longer matches, so a second change from it is refused.
  expect(await repos.receipts.transition(householdA, created.id, 'processing', { status: 'ready', failureReason: null })).toBeNull();
  expect(await repos.receipts.get(householdA, created.id)).toMatchObject({ status: 'failed', failureReason: 'stuck' });
  expect(await repos.receipts.transition(householdA, randomUUID(), 'failed', { status: 'ready' })).toBeNull();
}

/** R-19: `listFailedWithPhoto` returns only failed receipts that still hold a photo. */
export async function failedWithPhotoCase(repos: Repositories): Promise<void> {
  const household = await repos.households.createForUser(randomUUID());

  const withPhoto = await repos.receipts.create(household);
  await repos.receipts.update(household, withPhoto.id, {
    status: 'failed',
    failureReason: 'no_food_lines',
    storagePath: `${household}/${withPhoto.id}.jpg`,
  });

  const withoutPhoto = await repos.receipts.create(household);
  await repos.receipts.update(household, withoutPhoto.id, { status: 'failed', failureReason: 'stuck', storagePath: null });

  const readyWithPhoto = await repos.receipts.create(household);
  await repos.receipts.update(household, readyWithPhoto.id, { status: 'ready', storagePath: `${household}/${readyWithPhoto.id}.jpg` });

  // Only this household's rows are checked, so rows left by other tests in a shared database do not matter.
  const listed = (await repos.receipts.listFailedWithPhoto()).filter((receipt) => receipt.householdId === household);
  expect(listed).toHaveLength(1);
  expect(listed[0]).toMatchObject({
    id: withPhoto.id,
    status: 'failed',
    failureReason: 'no_food_lines',
    storagePath: `${household}/${withPhoto.id}.jpg`,
  });
}

/** FR8.2: deleting a household removes what it owns and nothing else. */
export async function householdCascadeCase(repos: Repositories): Promise<void> {
  const userA = randomUUID();
  const householdA = await repos.households.createForUser(userA);
  const householdB = await repos.households.createForUser(randomUUID());
  const itemA = await repos.items.create(newItem(householdA, 'Ouă'));
  const itemB = await repos.items.create(newItem(householdB, 'Ouă'));
  await repos.events.add({ householdId: householdA, userId: userA, type: 'food_item_added' });

  await repos.households.delete(householdA);

  expect(await repos.households.findForUser(userA)).toBeNull();
  expect(await repos.items.get(householdA, itemA.id)).toBeNull();
  expect(await repos.events.exists(userA, 'food_item_added')).toBe(false);
  expect(await repos.items.get(householdB, itemB.id)).not.toBeNull();
}
