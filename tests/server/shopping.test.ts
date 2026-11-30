import { describe, expect, it } from 'vitest';
import { createFixture } from './fixtures.ts';

describe('shopping service', () => {
  it('flags an item already at home, ignoring case and diacritics (FR6.2)', async () => {
    const { services, a } = await createFixture();
    const list = await services.shopping.createList(a.actor, 'Săptămâna asta');

    const cheese = await services.shopping.addItem(a.actor, list.id, { name: 'BRANZA' });
    const bread = await services.shopping.addItem(a.actor, list.id, { name: 'Pâine' });

    expect(cheese.atHome).toEqual([{ quantity: 300, unit: 'g' }]);
    expect(bread.atHome).toBeNull();
  });

  it('keeps, reduces or removes a flagged item (FR6.3)', async () => {
    const { services, a } = await createFixture();
    const list = await services.shopping.createList(a.actor, 'Lista');
    const eggs = await services.shopping.addItem(a.actor, list.id, { name: 'oua', quantity: 10, unit: 'pcs' });
    const cheese = await services.shopping.addItem(a.actor, list.id, { name: 'brânză' });

    const kept = await services.shopping.updateItem(a.actor, list.id, cheese.id, { keep: true });
    expect(kept.atHome).toBeNull();

    const reduced = await services.shopping.updateItem(a.actor, list.id, eggs.id, { quantity: 4 });
    expect(reduced).toMatchObject({ quantity: 4, atHome: null });

    await services.shopping.removeItem(a.actor, list.id, eggs.id);
    expect((await services.shopping.getList(a.actor, list.id)).items.map((item) => item.id)).toEqual([cheese.id]);
  });

  it('checks and unchecks items without changing the inventory (FR6.4)', async () => {
    const { services, a, repos } = await createFixture();
    const list = await services.shopping.createList(a.actor, 'Lista');
    const item = await services.shopping.addItem(a.actor, list.id, { name: 'Ouă', quantity: 6, unit: 'pcs' });
    const inventoryBefore = await services.inventory.list(a.actor);

    expect((await services.shopping.updateItem(a.actor, list.id, item.id, { checked: true })).checked).toBe(true);
    expect((await services.shopping.updateItem(a.actor, list.id, item.id, { checked: false })).checked).toBe(false);

    expect(await services.inventory.list(a.actor)).toEqual(inventoryBefore);
    expect(await repos.events.exists(a.actor.userId, 'shopping_item_checked')).toBe(true);
  });
});
