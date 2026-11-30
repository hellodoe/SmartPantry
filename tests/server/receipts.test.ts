import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFixture, FAKE_USAGE, JPEG_BYTES, aiFailure } from './fixtures.ts';

afterEach(() => {
  vi.useRealTimers();
});

describe('receipt service', () => {
  it('stores the extracted food lines for review and adds nothing before confirmation (FR3.3, FR3.4)', async () => {
    const { services, a, repos } = await createFixture();
    const before = await services.inventory.list(a.actor);

    const uploaded = await services.receipts.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
    const view = await services.receipts.get(a.actor, uploaded.id);

    expect(view.receipt.status).toBe('ready');
    expect(view.lines.map((line) => line.name)).toEqual(['Lapte 1,5%', 'Pâine albă']);
    expect(view.lines[1]).toMatchObject({ quantity: null, unit: null, price: 4.2 });
    expect(await services.inventory.list(a.actor)).toHaveLength(before.length);
    expect(await repos.events.exists(a.actor.userId, 'receipt_uploaded')).toBe(true);
    expect(await repos.aiUsage.listForHousehold(a.actor.householdId)).toMatchObject([{ purpose: 'receipt', inputTokens: FAKE_USAGE.inputTokens }]);
  });

  it('marks the receipt failed with a reason when the AI fails or finds no food (FR3.5)', async () => {
    const { services, a, ai } = await createFixture();
    ai.failWith = aiFailure();
    const failed = await services.receipts.upload(a.actor, { mediaType: 'image/png', bytes: JPEG_BYTES });
    expect((await services.receipts.get(a.actor, failed.id)).receipt).toMatchObject({ status: 'failed', failureReason: 'extraction_failed' });

    ai.failWith = null;
    ai.receiptLines = ai.receiptLines.filter((line) => !line.isFood);
    const empty = await services.receipts.upload(a.actor, { mediaType: 'image/png', bytes: JPEG_BYTES });
    expect((await services.receipts.get(a.actor, empty.id)).receipt).toMatchObject({ status: 'failed', failureReason: 'no_food_lines' });
  });

  it('confirms only the posted lines, deletes the photo and logs the R-01 events (FR3.6)', async () => {
    const { services, a, repos, storage } = await createFixture();
    const receipt = await services.receipts.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
    expect(storage.paths()).toHaveLength(1);
    const addedBefore = (await repos.events.listUntil('9999-12-31')).filter((e) => e.type === 'food_item_added').length;

    const items = await services.receipts.confirm(a.actor, receipt.id, {
      lines: [{ name: 'Lapte 1,5%', category: 'dairy', quantity: 1, unit: 'l', expiryDate: '2026-03-20', location: 'fridge' }],
    });

    expect(items.map((item) => item.name)).toEqual(['Lapte 1,5%']);
    expect(storage.paths()).toEqual([]);
    expect((await services.receipts.get(a.actor, receipt.id)).receipt).toMatchObject({ status: 'confirmed', storagePath: null });
    const events = await repos.events.listUntil('9999-12-31');
    expect(events.filter((e) => e.type === 'food_item_added').length - addedBefore).toBe(1);
    expect(events.filter((e) => e.type === 'receipt_confirmed')).toHaveLength(1);
  });

  it('deletes photos after 7 days and fails receipts stuck in processing for 10 minutes (FR3.6, R-07)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
    const { services, a, repos, storage } = await createFixture();
    const ready = await services.receipts.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
    const stuck = await repos.receipts.create(a.actor.householdId);
    await repos.receipts.update(a.actor.householdId, stuck.id, { status: 'processing' });

    vi.setSystemTime(new Date('2026-03-01T08:11:00Z'));
    expect((await services.receipts.get(a.actor, stuck.id)).receipt).toMatchObject({ status: 'failed', failureReason: 'stuck' });

    vi.setSystemTime(new Date('2026-03-08T09:00:00Z'));
    const result = await services.receipts.cleanup();
    expect(result.photosDeleted).toBe(1);
    expect(storage.paths()).toEqual([]);
    const after = await services.receipts.get(a.actor, ready.id);
    expect(after.receipt.storagePath).toBeNull();
    expect(after.lines).toHaveLength(2);
  });
});
