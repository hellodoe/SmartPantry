/**
 * Receipt scanning (FR3). Upload stores the photo privately and starts background
 * processing; processing asks the AI for lines and stores them for review; nothing
 * enters the inventory until the user confirms (FR3.4). Photos are deleted on confirm,
 * on discard, or by the daily cleanup after 7 days (FR3.6). A receipt still processing
 * 10 minutes after upload (R-07), or still waiting for processing to start 2 minutes
 * after upload (review R-02), is failed as `stuck` and its photo is deleted.
 * Every status change made by the job and the stuck rule is conditional on the status that
 * was read (review R-11), so neither can overwrite the other's result.
 */
import {
  RECEIPT_NOT_STARTED_MS,
  RECEIPT_PHOTO_TTL_MS,
  RECEIPT_STUCK_MS,
  normalizeName,
  type ReceiptFailureReason,
  type ReceiptMimeType,
} from '../../shared/domain.ts';
import { fieldErrors, receiptUploadSchema, type ReceiptConfirmInput } from '../../shared/schemas.ts';
import type { FoodItem, Receipt, ReceiptLine } from '../../shared/types.ts';
import { ConflictError, NotFoundError, ValidationError } from '../errors.ts';
import type { Logger } from '../logger.ts';
import {
  AiError,
  type Actor,
  type AiProvider,
  type FileStorage,
  type Jobs,
  type ReceiptJob,
  type ReceiptPatch,
  type Repositories,
} from '../ports.ts';
import type { EventService } from './events.ts';
import { recordAiUsage } from './ai-usage.ts';

export interface ReceiptView {
  receipt: Receipt;
  lines: ReceiptLine[];
}

export interface CleanupResult {
  stuckFailed: number;
  photosDeleted: number;
}

export interface ReceiptService {
  upload(actor: Actor, file: { mediaType: string; bytes: Uint8Array }): Promise<Receipt>;
  get(actor: Actor, id: string): Promise<ReceiptView>;
  process(job: ReceiptJob): Promise<void>;
  confirm(actor: Actor, id: string, input: ReceiptConfirmInput): Promise<FoodItem[]>;
  discard(actor: Actor, id: string): Promise<Receipt>;
  cleanup(now?: Date): Promise<CleanupResult>;
}

export interface ReceiptDeps {
  repos: Repositories;
  storage: FileStorage;
  ai: AiProvider;
  jobs: Jobs;
  events: EventService;
  logger: Logger;
}

const EXTENSIONS: Record<ReceiptMimeType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function createReceiptService(deps: ReceiptDeps): ReceiptService {
  const { repos, storage, ai, jobs, events, logger } = deps;

  async function fail(householdId: string, id: string, reason: ReceiptFailureReason): Promise<Receipt | null> {
    return repos.receipts.update(householdId, id, { status: 'failed', failureReason: reason });
  }

  /** Deletes the photo and clears the path; a storage failure is logged and left for the cleanup. */
  async function deletePhoto(receipt: Receipt): Promise<string | null> {
    if (!receipt.storagePath) return null;
    try {
      await storage.delete([receipt.storagePath]);
      return null;
    } catch (error) {
      logger.log('error', 'Receipt photo deletion failed; the daily cleanup will retry', { receiptId: receipt.id, error });
      return receipt.storagePath;
    }
  }

  /**
   * R-07, R-02: whether a receipt waited too long at `now`: `processing` for longer than
   * `RECEIPT_STUCK_MS`, or still `uploaded` (never claimed) for longer than `RECEIPT_NOT_STARTED_MS`.
   */
  function isStuck(receipt: Receipt, now: number): boolean {
    if (receipt.status === 'processing') return receipt.createdAt < new Date(now - RECEIPT_STUCK_MS).toISOString();
    if (receipt.status === 'uploaded') return receipt.createdAt < new Date(now - RECEIPT_NOT_STARTED_MS).toISOString();
    return false;
  }

  /**
   * Fails a stuck receipt (FR3.5 shows the `stuck` message and manual entry) and deletes its photo.
   * Review R-11: the change applies only while the receipt is still in the status that was read,
   * so a `ready` written by the job in the meantime is never overwritten. Returns null, and deletes
   * nothing, when the status had already moved on.
   */
  async function failStuck(receipt: Receipt): Promise<Receipt | null> {
    const failed = await repos.receipts.transition(receipt.householdId, receipt.id, receipt.status, {
      status: 'failed',
      failureReason: 'stuck',
      storagePath: null,
    });
    if (!failed) return null;
    const remaining = await deletePhoto(receipt);
    if (remaining === null) return failed;
    // The deletion failed: keep the path on the (still failed) receipt so the daily cleanup retries it.
    return (await repos.receipts.transition(receipt.householdId, receipt.id, 'failed', { storagePath: remaining })) ?? failed;
  }

  /** Final job write from `processing` (R-11); null when the receipt was failed as stuck meanwhile. */
  async function finishProcessing(receipt: Receipt, patch: ReceiptPatch): Promise<Receipt | null> {
    const finished = await repos.receipts.transition(receipt.householdId, receipt.id, 'processing', patch);
    if (!finished) {
      logger.log('warn', 'Receipt job result dropped: the receipt is no longer processing', {
        receiptId: receipt.id,
        intended: patch.status,
      });
    }
    return finished;
  }

  async function requireReceipt(actor: Actor, id: string): Promise<Receipt> {
    const receipt = await repos.receipts.get(actor.householdId, id);
    if (!receipt) throw new NotFoundError();
    return receipt;
  }

  async function extract(receipt: Receipt): Promise<void> {
    const file = await storage.read(receipt.storagePath!);
    const mediaType = receiptUploadSchema.shape.mediaType.parse(file.contentType);
    const result = await ai.readReceipt({ mediaType, base64: Buffer.from(file.bytes).toString('base64') });
    await recordAiUsage(repos, receipt.householdId, 'receipt', result.usage);
    const foodLines = result.lines.filter((line) => line.isFood && line.name.trim().length > 0);
    if (foodLines.length === 0) {
      await finishProcessing(receipt, { status: 'failed', failureReason: 'no_food_lines' });
      return;
    }
    // Lines are written before the `ready` transition, so a poll never sees `ready` without its
    // lines. `get()` reads lines only for a ready receipt, so lines on a still-processing receipt
    // are invisible. If the transition does not match (the receipt was failed as stuck during the
    // AI call), the lines are removed again: lines exist only for a ready receipt.
    await repos.receiptLines.replaceForReceipt(
      receipt.householdId,
      receipt.id,
      foodLines.map((line, position) => ({
        receiptId: receipt.id,
        householdId: receipt.householdId,
        position,
        name: line.name.trim(),
        quantity: line.quantity,
        unit: line.unit,
        price: line.price,
        confidence: line.confidence,
        suggestedCategory: line.suggestedCategory,
      })),
    );
    if (!(await finishProcessing(receipt, { status: 'ready', failureReason: null }))) {
      await repos.receiptLines.replaceForReceipt(receipt.householdId, receipt.id, []);
    }
  }

  return {
    async upload(actor, file) {
      const check = { mediaType: file.mediaType, sizeBytes: file.bytes.byteLength };
      const parsed = receiptUploadSchema.safeParse(check);
      if (!parsed.success) throw new ValidationError(fieldErrors(parsed.error, check));

      const created = await repos.receipts.create(actor.householdId);
      const path = `${actor.householdId}/${created.id}.${EXTENSIONS[parsed.data.mediaType]}`;
      try {
        await storage.upload(path, file.bytes, parsed.data.mediaType);
      } catch (error) {
        await fail(actor.householdId, created.id, 'extraction_failed');
        throw error;
      }
      const receipt = (await repos.receipts.update(actor.householdId, created.id, { storagePath: path }))!;
      await events.record(actor, 'receipt_uploaded');
      try {
        await jobs.processReceipt({ receiptId: receipt.id, householdId: actor.householdId });
      } catch (error) {
        logger.log('error', 'Could not start receipt processing', { receiptId: receipt.id, error });
        return (await fail(actor.householdId, receipt.id, 'extraction_failed')) ?? receipt;
      }
      return (await repos.receipts.get(actor.householdId, receipt.id)) ?? receipt;
    },

    async get(actor, id) {
      let receipt = await requireReceipt(actor, id);
      if (isStuck(receipt, Date.now())) {
        // R-11: when the status moved on since the read (e.g. the job just wrote `ready`), show the current state.
        receipt = (await failStuck(receipt)) ?? (await requireReceipt(actor, id));
      }
      const lines = receipt.status === 'ready' ? await repos.receiptLines.listForReceipt(actor.householdId, id) : [];
      return { receipt, lines };
    },

    async process(job) {
      // R-11: claim atomically; a receipt already claimed, failed as stuck or discarded is left alone.
      const receipt = await repos.receipts.transition(job.householdId, job.receiptId, 'uploaded', { status: 'processing' });
      if (!receipt) {
        logger.log('warn', 'Receipt job skipped: not waiting for processing', { receiptId: job.receiptId });
        return;
      }
      if (!receipt.storagePath) {
        logger.log('warn', 'Receipt job has no photo to read', { receiptId: receipt.id });
        await finishProcessing(receipt, { status: 'failed', failureReason: 'extraction_failed' });
        return;
      }
      try {
        await extract(receipt);
      } catch (error) {
        // The AI usage is recorded even when the result is dropped: the call was paid for (NFR11).
        if (error instanceof AiError) {
          await recordAiUsage(repos, receipt.householdId, 'receipt', error.usage);
        }
        logger.log('error', 'Receipt extraction failed', { receiptId: receipt.id, error });
        await finishProcessing(receipt, { status: 'failed', failureReason: 'extraction_failed' });
      }
    },

    async confirm(actor, id, input) {
      const receipt = await requireReceipt(actor, id);
      if (receipt.status !== 'ready') throw new ConflictError();
      const items: FoodItem[] = [];
      for (const line of input.lines) {
        items.push(
          await repos.items.create({
            householdId: actor.householdId,
            name: line.name,
            nameNormalized: normalizeName(line.name),
            category: line.category,
            quantity: line.quantity,
            unit: line.unit,
            expiryDate: line.expiryDate ?? null,
            location: line.location ?? null,
            status: 'active',
          }),
        );
        await events.record(actor, 'food_item_added');
      }
      await events.record(actor, 'receipt_confirmed');
      const storagePath = await deletePhoto(receipt);
      await repos.receipts.update(actor.householdId, id, { status: 'confirmed', storagePath });
      return items;
    },

    async discard(actor, id) {
      const receipt = await requireReceipt(actor, id);
      if (receipt.status === 'confirmed' || receipt.status === 'discarded') throw new ConflictError();
      const storagePath = await deletePhoto(receipt);
      return (await repos.receipts.update(actor.householdId, id, { status: 'discarded', storagePath }))!;
    },

    /** Daily sweep: fail stuck receipts (R-07, R-02) and delete photos older than 7 days (FR3.6). */
    async cleanup(now = new Date()) {
      const processingBefore = new Date(now.getTime() - RECEIPT_STUCK_MS).toISOString();
      const notStartedBefore = new Date(now.getTime() - RECEIPT_NOT_STARTED_MS).toISOString();
      const photoBefore = new Date(now.getTime() - RECEIPT_PHOTO_TTL_MS);
      const stuck = [
        ...(await repos.receipts.listInStatusCreatedBefore('processing', processingBefore)),
        ...(await repos.receipts.listInStatusCreatedBefore('uploaded', notStartedBefore)),
      ];
      let stuckFailed = 0;
      for (const receipt of stuck) {
        // R-11: a receipt whose status moved on since the listing is not counted or touched.
        if (await failStuck(receipt)) stuckFailed += 1;
      }
      let photosDeleted = 0;
      for (const receipt of await repos.receipts.listWithPhotoUploadedBefore(photoBefore.toISOString())) {
        const remaining = await deletePhoto(receipt);
        if (remaining === null) {
          await repos.receipts.update(receipt.householdId, receipt.id, { storagePath: null });
          photosDeleted += 1;
        }
      }
      const orphans = await storage.listOlderThan(photoBefore);
      if (orphans.length > 0) {
        await storage.delete(orphans);
        photosDeleted += orphans.length;
      }
      return { stuckFailed, photosDeleted };
    },
  };
}
