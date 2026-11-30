import { afterEach, describe, expect, it, vi } from 'vitest';
import { silentLogger } from '../../server/logger.ts';
import type { FileStorage, ReceiptJob, Repositories } from '../../server/ports.ts';
import { createEventService } from '../../server/services/events.ts';
import { createReceiptService, type ReceiptService } from '../../server/services/receipts.ts';
import { createFixture, FAKE_USAGE, JPEG_BYTES, aiFailure, type Fixture } from './fixtures.ts';

afterEach(() => {
  vi.useRealTimers();
});

/**
 * A receipt service over the fixture's stores whose job starter is `startJob`, which gets the
 * service itself so it can run the real job before failing. `storage` replaces the fixture's.
 */
function serviceWith(
  fixture: Fixture,
  startJob: (job: ReceiptJob, service: ReceiptService) => Promise<void>,
  storage: FileStorage = fixture.storage,
): ReceiptService {
  const service: ReceiptService = createReceiptService({
    repos: fixture.repos,
    storage,
    ai: fixture.ai,
    jobs: { processReceipt: (job) => startJob(job, service), generateMeals: async () => {} },
    events: createEventService(fixture.repos),
    logger: silentLogger,
  });
  return service;
}

/** The fixture's storage, except that `delete` rejects while `failing.on` is true. */
function flakyDeleteStorage(fixture: Fixture) {
  const failing = { on: true };
  const storage: FileStorage = {
    ...fixture.storage,
    async delete(paths) {
      if (failing.on) throw new Error('storage unavailable');
      return fixture.storage.delete(paths);
    },
  };
  return { storage, failing };
}

/** An uploaded receipt with its photo stored, as if the background job never ran. */
async function uploadedWithoutJob(fixture: Fixture) {
  const { repos, storage, a } = fixture;
  const created = await repos.receipts.create(a.actor.householdId);
  const path = `${a.actor.householdId}/${created.id}.jpg`;
  await storage.upload(path, JPEG_BYTES, 'image/jpeg');
  return (await repos.receipts.update(a.actor.householdId, created.id, { storagePath: path }))!;
}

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

  describe('a receipt whose processing never starts (R-02, FR3.5)', () => {
    it('reads back as failed/stuck with its photo deleted once it is older than 2 minutes', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const fixture = await createFixture();
      const receipt = await uploadedWithoutJob(fixture);
      expect(fixture.storage.paths()).toEqual([receipt.storagePath]);

      vi.setSystemTime(new Date('2026-03-01T08:02:01Z'));
      const view = await fixture.services.receipts.get(fixture.a.actor, receipt.id);

      expect(view.receipt).toMatchObject({ status: 'failed', failureReason: 'stuck', storagePath: null });
      expect(fixture.storage.paths()).toEqual([]);
      expect(fixture.ai.receiptCalls).toHaveLength(0);
    });

    it('stays uploaded, with its photo, while it is younger than 2 minutes', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const fixture = await createFixture();
      const receipt = await uploadedWithoutJob(fixture);

      vi.setSystemTime(new Date('2026-03-01T08:01:59Z'));
      const view = await fixture.services.receipts.get(fixture.a.actor, receipt.id);

      expect(view.receipt).toMatchObject({ status: 'uploaded', failureReason: null, storagePath: receipt.storagePath });
      expect(fixture.storage.paths()).toEqual([receipt.storagePath]);
    });

    it('is failed by the cleanup sweep, while a fresh uploaded receipt is left alone', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const fixture = await createFixture();
      const stale = await uploadedWithoutJob(fixture);
      vi.setSystemTime(new Date('2026-03-01T08:02:30Z'));
      const fresh = await uploadedWithoutJob(fixture);

      vi.setSystemTime(new Date('2026-03-01T08:03:00Z'));
      const result = await fixture.services.receipts.cleanup();

      expect(result.stuckFailed).toBe(1);
      expect(await fixture.repos.receipts.get(fixture.a.actor.householdId, stale.id)).toMatchObject({
        status: 'failed',
        failureReason: 'stuck',
        storagePath: null,
      });
      expect(await fixture.repos.receipts.get(fixture.a.actor.householdId, fresh.id)).toMatchObject({ status: 'uploaded' });
      expect(fixture.storage.paths()).toEqual([fresh.storagePath]);
    });
  });

  describe('status changes only from the status that was read (R-11, FR3.2, FR3.5, FR3.6)', () => {
    it('keeps a receipt that became ready between the stuck read and the stuck write, with its photo and lines', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const fixture = await createFixture();
      const { repos, storage, ai, a } = fixture;
      // A receipt the job is processing: claimed, photo stored, lines already extracted.
      const receipt = await uploadedWithoutJob(fixture);
      await repos.receipts.update(a.actor.householdId, receipt.id, { status: 'processing' });
      await repos.receiptLines.replaceForReceipt(a.actor.householdId, receipt.id, [
        { receiptId: receipt.id, householdId: a.actor.householdId, position: 0, name: 'Lapte', quantity: 1, unit: 'l', price: 7.5, confidence: 0.9, suggestedCategory: 'dairy' },
      ]);

      // The repository hands `get()` the `processing` receipt, then the job writes `ready`
      // before the stuck rule writes: the race R-11 describes.
      let raced = false;
      const racingRepos: Repositories = {
        ...repos,
        receipts: {
          ...repos.receipts,
          async get(householdId, id) {
            const read = await repos.receipts.get(householdId, id);
            if (!raced && read?.status === 'processing') {
              raced = true;
              await repos.receipts.update(householdId, id, { status: 'ready', failureReason: null });
            }
            return read;
          },
        },
      };
      const service = createReceiptService({
        repos: racingRepos,
        storage,
        ai,
        jobs: { processReceipt: async () => {}, generateMeals: async () => {} },
        events: createEventService(racingRepos),
        logger: silentLogger,
      });

      vi.setSystemTime(new Date('2026-03-01T08:11:00Z'));
      const view = await service.get(a.actor, receipt.id);

      expect(raced).toBe(true);
      expect(view.receipt).toMatchObject({ status: 'ready', failureReason: null, storagePath: receipt.storagePath });
      expect(view.lines.map((line) => line.name)).toEqual(['Lapte']);
      expect(storage.paths()).toEqual([receipt.storagePath]);
    });

    it('makes no AI call and leaves the receipt failed when a late job arrives after the stuck rule', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const fixture = await createFixture();
      const receipt = await uploadedWithoutJob(fixture);
      vi.setSystemTime(new Date('2026-03-01T08:02:01Z'));
      expect((await fixture.services.receipts.get(fixture.a.actor, receipt.id)).receipt).toMatchObject({ status: 'failed', failureReason: 'stuck' });

      await fixture.services.receipts.process({ receiptId: receipt.id, householdId: fixture.a.actor.householdId });

      expect(fixture.ai.receiptCalls).toHaveLength(0);
      expect(await fixture.repos.receipts.get(fixture.a.actor.householdId, receipt.id)).toMatchObject({
        status: 'failed',
        failureReason: 'stuck',
        storagePath: null,
      });
      expect(await fixture.repos.receiptLines.listForReceipt(fixture.a.actor.householdId, receipt.id)).toEqual([]);
    });

    it('does not turn a receipt failed as stuck during the AI call into ready, and writes no lines', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const fixture = await createFixture();
      const { ai, a, repos, services, storage } = fixture;
      const receipt = await uploadedWithoutJob(fixture);

      // While the AI is reading, 11 minutes pass and the user's poll fails the receipt as stuck.
      const readReceipt = ai.readReceipt.bind(ai);
      ai.readReceipt = async (image) => {
        vi.setSystemTime(new Date('2026-03-01T08:11:00Z'));
        expect((await services.receipts.get(a.actor, receipt.id)).receipt).toMatchObject({ status: 'failed', failureReason: 'stuck' });
        return readReceipt(image);
      };

      await services.receipts.process({ receiptId: receipt.id, householdId: a.actor.householdId });

      expect(ai.receiptCalls).toHaveLength(1);
      expect(await repos.receipts.get(a.actor.householdId, receipt.id)).toMatchObject({ status: 'failed', failureReason: 'stuck', storagePath: null });
      expect(await repos.receiptLines.listForReceipt(a.actor.householdId, receipt.id)).toEqual([]);
      expect(storage.paths()).toEqual([]);
      // The call was paid for, so its usage is still recorded (NFR11).
      expect(await repos.aiUsage.listForHousehold(a.actor.householdId)).toMatchObject([{ purpose: 'receipt', inputTokens: FAKE_USAGE.inputTokens }]);
    });
  });

  describe('the upload failure path changes the status only from uploaded (R-15, FR3.5, FR3.6)', () => {
    it('returns the ready receipt with its lines and photo when the job start throws after the job finished', async () => {
      const fixture = await createFixture();
      const { a, repos, storage } = fixture;
      // A network error after the background function already ran to completion.
      const service = serviceWith(fixture, async (job, self) => {
        await self.process(job);
        throw new Error('network error after start');
      });

      const uploaded = await service.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });

      expect(uploaded).toMatchObject({ status: 'ready', failureReason: null });
      expect(uploaded.storagePath).not.toBeNull();
      expect(storage.paths()).toEqual([uploaded.storagePath]);
      expect((await repos.receiptLines.listForReceipt(a.actor.householdId, uploaded.id)).map((line) => line.name)).toEqual([
        'Lapte 1,5%',
        'Pâine albă',
      ]);
    });

    it('fails the receipt as extraction_failed and deletes its photo when the job never started', async () => {
      const fixture = await createFixture();
      const { a, ai, repos, storage } = fixture;
      const service = serviceWith(fixture, async () => {
        throw new Error('background function returned 500');
      });

      const uploaded = await service.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });

      expect(uploaded).toMatchObject({ status: 'failed', failureReason: 'extraction_failed', storagePath: null });
      expect(await repos.receipts.get(a.actor.householdId, uploaded.id)).toMatchObject({ status: 'failed', storagePath: null });
      expect(storage.paths()).toEqual([]);
      expect(ai.receiptCalls).toHaveLength(0);
    });
  });

  describe('a photo whose deletion failed is retried by the next daily cleanup (R-16, FR3.6)', () => {
    /** A receipt failed as stuck by `get()` while storage deletion was down. */
    async function stuckWhileStorageDown() {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const fixture = await createFixture();
      const { storage, failing } = flakyDeleteStorage(fixture);
      const service = serviceWith(fixture, async () => {}, storage);
      const receipt = await uploadedWithoutJob(fixture);
      vi.setSystemTime(new Date('2026-03-01T08:02:01Z'));
      const view = await service.get(fixture.a.actor, receipt.id);
      return { fixture, service, failing, receipt, view };
    }

    it('keeps the photo path on the failed/stuck receipt when storage.delete throws during the stuck rule', async () => {
      const { fixture, receipt, view } = await stuckWhileStorageDown();

      expect(view.receipt).toMatchObject({ status: 'failed', failureReason: 'stuck', storagePath: receipt.storagePath });
      expect(await fixture.repos.receipts.get(fixture.a.actor.householdId, receipt.id)).toMatchObject({
        status: 'failed',
        failureReason: 'stuck',
        storagePath: receipt.storagePath,
      });
      expect(fixture.storage.paths()).toEqual([receipt.storagePath]);
    });

    it('deletes that photo and clears the path on the next cleanup the same day, once storage works', async () => {
      const { fixture, service, failing, receipt } = await stuckWhileStorageDown();
      failing.on = false;

      vi.setSystemTime(new Date('2026-03-01T23:00:00Z'));
      const result = await service.cleanup();

      expect(result).toEqual({ stuckFailed: 0, photosDeleted: 1 });
      expect(fixture.storage.paths()).toEqual([]);
      expect(await fixture.repos.receipts.get(fixture.a.actor.householdId, receipt.id)).toMatchObject({
        status: 'failed',
        failureReason: 'stuck',
        storagePath: null,
      });
    });

    it('leaves the path in place when the retry fails again, for the following run', async () => {
      const { fixture, service, receipt } = await stuckWhileStorageDown();

      vi.setSystemTime(new Date('2026-03-01T23:00:00Z'));
      const result = await service.cleanup();

      expect(result).toEqual({ stuckFailed: 0, photosDeleted: 0 });
      expect(await fixture.repos.receipts.get(fixture.a.actor.householdId, receipt.id)).toMatchObject({
        status: 'failed',
        storagePath: receipt.storagePath,
      });
      expect(fixture.storage.paths()).toEqual([receipt.storagePath]);
    });

    it('does not touch the photo of a ready receipt younger than 7 days', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const { services, a, repos, storage } = await createFixture();
      const ready = await services.receipts.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
      expect(ready.status).toBe('ready');

      vi.setSystemTime(new Date('2026-03-07T08:00:00Z'));
      const result = await services.receipts.cleanup();

      expect(result).toEqual({ stuckFailed: 0, photosDeleted: 0 });
      expect(storage.paths()).toEqual([ready.storagePath]);
      expect(await repos.receipts.get(a.actor.householdId, ready.id)).toMatchObject({ status: 'ready', storagePath: ready.storagePath });
    });
  });

  describe('a receipt the job failed has its photo deleted at the next daily cleanup (R-18, FR3.6, NFR8)', () => {
    it('keeps the photo of a no_food_lines receipt until cleanup() runs, which then deletes it and counts it', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T08:00:00Z'));
      const { services, a, ai, repos, storage } = await createFixture();
      ai.receiptLines = ai.receiptLines.filter((line) => !line.isFood);
      const failed = await services.receipts.upload(a.actor, { mediaType: 'image/jpeg', bytes: JPEG_BYTES });
      expect(failed).toMatchObject({ status: 'failed', failureReason: 'no_food_lines' });
      expect(failed.storagePath).not.toBeNull();

      // One day later, before the sweep: reading the receipt does not touch its photo.
      vi.setSystemTime(new Date('2026-03-02T08:00:00Z'));
      expect((await services.receipts.get(a.actor, failed.id)).receipt).toMatchObject({
        status: 'failed',
        storagePath: failed.storagePath,
      });
      expect(storage.paths()).toEqual([failed.storagePath]);

      const result = await services.receipts.cleanup();

      expect(result).toEqual({ stuckFailed: 0, photosDeleted: 1 });
      expect(storage.paths()).toEqual([]);
      expect(await repos.receipts.get(a.actor.householdId, failed.id)).toMatchObject({
        status: 'failed',
        failureReason: 'no_food_lines',
        storagePath: null,
      });
    });
  });
});
