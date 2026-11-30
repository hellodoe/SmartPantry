import { describe, expect, it } from 'vitest';
import { addDays, todayInBucharest } from '../../shared/domain.ts';
import { createFixture, idea, sampleItem } from './fixtures.ts';

describe('meal service', () => {
  it('returns at least 3 ideas with ingredients split into have and missing (FR5.2, FR5.3)', async () => {
    const { services, a, repos } = await createFixture();

    const meal = await services.meals.request(a.actor, { servings: 2, timeMinutes: 30 });
    const ready = await services.meals.get(a.actor, meal.id);

    expect(ready.status).toBe('ready');
    expect(ready.ideas).toHaveLength(3);
    expect(ready.ideas![0]).toMatchObject({
      title: 'Omletă cu brânză',
      ingredients: { have: [{ name: 'Ouă' }, { name: 'Brânză' }], missing: [{ name: 'Sare' }] },
    });
    expect(await repos.events.exists(a.actor.userId, 'recipe_suggestion_generated')).toBe(true);
  });

  it('fails without showing partial ideas when fewer than 3 are usable (FR5.6)', async () => {
    const { services, a, ai } = await createFixture();
    ai.mealIdeas = [idea('Supă', ['Apă']), { title: '', ingredients: [], steps: [] }, idea('Ceai', ['Apă'])];

    const meal = await services.meals.request(a.actor, { servings: 1, timeMinutes: 15 });
    const failed = await services.meals.get(a.actor, meal.id);

    expect(failed.status).toBe('failed');
    expect(failed.ideas).toBeNull();
  });

  it('adds missing ingredients to the chosen list, or to a default list it creates (FR5.4, R-05)', async () => {
    const { services, a } = await createFixture();
    const meal = await services.meals.request(a.actor, { servings: 2, timeMinutes: 30 });

    const toDefault = await services.meals.addMissing(a.actor, meal.id, { ideaIndex: 0 });
    expect(toDefault.list.name).toBe('Lista de cumpărături');
    expect(toDefault.added.map((item) => item.name)).toEqual(['Sare']);

    const chosen = await services.shopping.createList(a.actor, 'Piață');
    const toChosen = await services.meals.addMissing(a.actor, meal.id, { ideaIndex: 1, listId: chosen.id });
    expect(toChosen.list.id).toBe(chosen.id);
    expect((await services.shopping.getList(a.actor, chosen.id)).items.map((item) => item.name)).toEqual(['Paste', 'Roșii', 'Busuioc']);
  });

  it('sends the AI only names, quantities, units, urgency, servings and time, most urgent first (NFR8)', async () => {
    const { services, a, ai } = await createFixture();
    await services.inventory.add(a.actor, sampleItem({ name: 'Iaurt', expiryDate: addDays(todayInBucharest(), 1) }));

    await services.meals.request(a.actor, { servings: 3, timeMinutes: 60 });

    const payload = ai.mealCalls[0]!;
    const sent = JSON.stringify(payload);
    expect(sent).not.toContain(a.email);
    expect(sent).not.toContain(a.actor.userId);
    expect(sent).not.toContain(a.actor.householdId);
    for (const item of a.items) expect(sent).not.toContain(item.id);
    expect(Object.keys(payload).sort()).toEqual(['items', 'servings', 'timeMinutes']);
    expect(Object.keys(payload.items[0]!).sort()).toEqual(['name', 'quantity', 'unit', 'urgency']);
    expect(payload.items[0]).toMatchObject({ name: 'Iaurt', urgency: 'urgent' });
  });

  it('records "I\'m cooking this" as recipe_suggestion_used once and leaves the inventory unchanged (FR5.5)', async () => {
    const { services, a, repos } = await createFixture();
    const meal = await services.meals.request(a.actor, { servings: 2, timeMinutes: 30 });
    const before = await repos.items.list(a.actor.householdId);
    const usedEvents = async () =>
      (await repos.events.listUntil('9999-12-31')).filter((e) => e.type === 'recipe_suggestion_used' && e.userId === a.actor.userId);

    expect(await usedEvents()).toHaveLength(0);
    await services.meals.markCooking(a.actor, meal.id);

    expect(await usedEvents()).toHaveLength(1);
    expect(await repos.items.list(a.actor.householdId)).toEqual(before);
  });

  it('refuses "I\'m cooking this" on an idea that is not ready, without recording it (FR5.5)', async () => {
    const { services, a, ai, repos } = await createFixture();
    ai.mealIdeas = [];
    const failed = await services.meals.request(a.actor, { servings: 1, timeMinutes: 15 });

    await expect(services.meals.markCooking(a.actor, failed.id)).rejects.toThrow();
    expect(await repos.events.exists(a.actor.userId, 'recipe_suggestion_used')).toBe(false);
  });

  it('records the token usage of every meal-idea call (NFR11)', async () => {
    const { services, a, repos } = await createFixture();
    await services.meals.request(a.actor, { servings: 2, timeMinutes: 15 });

    expect(await repos.aiUsage.listForHousehold(a.actor.householdId)).toMatchObject([
      { purpose: 'meal_ideas', model: 'fake-model', inputTokens: 120, outputTokens: 80 },
    ]);
  });
});
