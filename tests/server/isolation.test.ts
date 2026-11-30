/**
 * NFR4, FR1.3: household B, authenticated, calls every record endpoint with household
 * A's ids. Every call is answered 404, as if the record did not exist, and A's data is
 * unchanged afterwards.
 */
import { describe, expect, it } from 'vitest';
import { createFixture, JPEG_BYTES, type Fixture } from './fixtures.ts';
import { buildApp, type TestApp } from './http-helpers.ts';

async function expectAllNotFound(api: TestApp, token: string, calls: Array<[string, string, unknown?]>): Promise<void> {
  for (const [method, path, body] of calls) {
    const response = await api.call(method, path, { token, body });
    expect({ method, path, status: response.status }).toEqual({ method, path, status: 404 });
  }
}

async function setup(): Promise<{ fixture: Fixture; api: TestApp }> {
  const fixture = await createFixture();
  return { fixture, api: buildApp(fixture) };
}

describe('household isolation', () => {
  it('protects items', async () => {
    const { fixture, api } = await setup();
    const { a, b } = fixture;
    const item = a.items[0]!;

    await expectAllNotFound(api, b.token, [
      ['PATCH', `/api/items/${item.id}`, { quantity: 1 }],
      ['DELETE', `/api/items/${item.id}`],
      ['POST', `/api/items/${item.id}/consume`],
      ['POST', `/api/items/${item.id}/use`, { quantity: 1 }],
      ['POST', `/api/items/${item.id}/discard`],
    ]);

    expect(await fixture.repos.items.get(a.actor.householdId, item.id)).toEqual(item);
    const bList = await api.call('GET', '/api/items', { token: b.token });
    expect(bList.body.map((row: { id: string }) => row.id)).not.toContain(item.id);
  });

  it('protects receipts', async () => {
    const { fixture, api } = await setup();
    const { a, b } = fixture;
    const receipt = await fixture.services.receipts.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
    const before = await fixture.services.receipts.get(a.actor, receipt.id);

    await expectAllNotFound(api, b.token, [
      ['GET', `/api/receipts/${receipt.id}`],
      ['POST', `/api/receipts/${receipt.id}/confirm`, { lines: [{ name: 'Lapte', category: 'dairy', quantity: 1, unit: 'l' }] }],
      ['POST', `/api/receipts/${receipt.id}/discard`],
    ]);

    expect(await fixture.services.receipts.get(a.actor, receipt.id)).toEqual(before);
    expect(fixture.storage.paths()).toHaveLength(1);
  });

  it('protects meal ideas', async () => {
    const { fixture, api } = await setup();
    const { a, b } = fixture;
    const meal = await fixture.services.meals.request(a.actor, { servings: 2, timeMinutes: 30 });
    const bList = await fixture.services.shopping.createList(b.actor, 'Lista B');

    await expectAllNotFound(api, b.token, [
      ['GET', `/api/meals/${meal.id}`],
      ['POST', `/api/meals/${meal.id}/cook`],
      ['POST', `/api/meals/${meal.id}/add-missing`, { ideaIndex: 0, listId: bList.id }],
    ]);

    expect(await fixture.repos.events.exists(b.actor.userId, 'recipe_suggestion_used')).toBe(false);
    expect((await fixture.services.shopping.getList(b.actor, bList.id)).items).toEqual([]);
  });

  it('protects shopping lists and their items, also through B\'s own list', async () => {
    const { fixture, api } = await setup();
    const { a, b } = fixture;
    const list = await fixture.services.shopping.createList(a.actor, 'Lista A');
    const item = await fixture.services.shopping.addItem(a.actor, list.id, { name: 'Pâine' });
    const bList = await fixture.services.shopping.createList(b.actor, 'Lista B');
    const before = await fixture.services.shopping.getList(a.actor, list.id);

    await expectAllNotFound(api, b.token, [
      ['GET', `/api/lists/${list.id}`],
      ['POST', `/api/lists/${list.id}/items`, { name: 'Lapte' }],
      ['PATCH', `/api/lists/${list.id}/items/${item.id}`, { checked: true }],
      ['DELETE', `/api/lists/${list.id}/items/${item.id}`],
      ['PATCH', `/api/lists/${bList.id}/items/${item.id}`, { checked: true }],
      ['DELETE', `/api/lists/${bList.id}/items/${item.id}`],
    ]);

    expect(await fixture.services.shopping.getList(a.actor, list.id)).toEqual(before);
    const bLists = await api.call('GET', '/api/lists', { token: b.token });
    expect(bLists.body.map((row: { id: string }) => row.id)).toEqual([bList.id]);
  });
});
