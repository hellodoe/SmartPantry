import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../server/errors.ts';
import { createFixture, sampleItem } from './fixtures.ts';

describe('inventory service', () => {
  it('adds an item that appears at once and filters by category and location (FR2.1, FR2.2)', async () => {
    const { services, a } = await createFixture();
    await services.inventory.add(a.actor, sampleItem({ name: 'Mere', category: 'fruit_vegetables', quantity: 1, unit: 'kg', location: 'pantry' }));

    const all = await services.inventory.list(a.actor);
    expect(all.map((item) => item.name).sort()).toEqual(['Brânză', 'Mere', 'Ouă']);
    expect((await services.inventory.list(a.actor, { category: 'fruit_vegetables' })).map((i) => i.name)).toEqual(['Mere']);
    expect((await services.inventory.list(a.actor, { location: 'pantry' })).map((i) => i.name)).toEqual(['Mere']);
    expect(await services.inventory.list(a.actor, { category: 'frozen' })).toEqual([]);
  });

  it('edits any field and deletes an item (FR2.3)', async () => {
    const { services, a, repos } = await createFixture();
    const cheese = a.items[1]!;

    const edited = await services.inventory.update(a.actor, cheese.id, { name: 'Telemea', expiryDate: '2026-04-01', location: 'freezer' });
    expect(edited).toMatchObject({ name: 'Telemea', nameNormalized: 'telemea', expiryDate: '2026-04-01', location: 'freezer' });
    expect(await repos.events.exists(a.actor.userId, 'food_item_updated')).toBe(true);

    await services.inventory.remove(a.actor, cheese.id);
    expect((await services.inventory.list(a.actor)).map((item) => item.id)).not.toContain(cheese.id);
  });

  it('lowers the quantity on partial use, consumes at the full amount and rejects more (FR2.4, R-06)', async () => {
    const { services, a } = await createFixture();
    const eggs = a.items[0]!; // 10 pcs

    expect((await services.inventory.usePart(a.actor, eggs.id, 4)).quantity).toBe(6);
    await expect(services.inventory.usePart(a.actor, eggs.id, 7)).rejects.toBeInstanceOf(ValidationError);

    const consumed = await services.inventory.usePart(a.actor, eggs.id, 6);
    expect(consumed.status).toBe('consumed');
    expect((await services.inventory.list(a.actor)).map((item) => item.id)).not.toContain(eggs.id);
  });

  it('lists only expired, urgent and soon items, earliest expiry first (FR4.2)', async () => {
    const { services, a } = await createFixture();
    const today = '2026-03-10';
    await services.inventory.add(a.actor, sampleItem({ name: 'Iaurt', expiryDate: '2026-03-15' }));
    await services.inventory.add(a.actor, sampleItem({ name: 'Smântână', expiryDate: '2026-03-08' }));
    await services.inventory.add(a.actor, sampleItem({ name: 'Unt', expiryDate: '2026-03-11' }));
    await services.inventory.add(a.actor, sampleItem({ name: 'Conservă', expiryDate: '2027-01-01' }));

    const soon = await services.inventory.useSoon(a.actor, today);
    expect(soon.map((item) => [item.name, item.urgency])).toEqual([
      ['Smântână', 'expired'],
      ['Unt', 'urgent'],
      ['Iaurt', 'soon'],
    ]);
  });
});
