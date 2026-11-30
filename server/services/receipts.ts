/**
 * Receipt scanning (FR3). Upload stores the photo privately and starts background
 * processing; processing asks the AI for lines and stores them for review; nothing
 * enters the inventory until the user confirms (FR3.4). Photos are deleted on confirm,
 * on discard, or by the daily cleanup after 7 days (FR3.6). A receipt still processing
 * 10 minutes after upload is failed (R-07).
 */
import {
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
import { AiError, type Actor, type AiProvider, type FileStorage, type Jobs, type ReceiptJob, type Repositories } from '../ports.ts';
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
      await fail(receipt.householdId, receipt.id, 'no_food_lines');
      return;
    }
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
    await repos.receipts.update(receipt.householdId, receipt.id, { status: 'ready', failureReason: null });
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
      const stuckBefore = new Date(Date.now() - RECEIPT_STUCK_MS).toISOString();
      if (receipt.status === 'processing' && receipt.createdAt < stuckBefore) {
        receipt = (await fail(actor.householdId, id, 'stuck')) ?? receipt;
      }
      const lines = receipt.status === 'ready' ? await repos.receiptLines.listForReceipt(actor.householdId, id) : [];
      return { receipt, lines };
    },

    async process(job) {
      const receipt = await repos.receipts.get(job.householdId, job.receiptId);
      if (!receipt || receipt.status !== 'uploaded' || !receipt.storagePath) {
        logger.log('warn', 'Receipt job skipped: not waiting for processing', { receiptId: job.receiptId });
        return;
      }
      await repos.receipts.update(job.householdId, job.receiptId, { status: 'processing' });
      try {
        await extract(receipt);
      } catch (error) {
        if (error instanceof AiError) {
          await recordAiUsage(repos, receipt.householdId, 'receipt', error.usage);
        }
        logger.log('error', 'Receipt extraction failed', { receiptId: receipt.id, error });
        await fail(receipt.householdId, receipt.id, 'extraction_failed');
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

    /** Daily sweep: fail stuck receipts (R-07) and delete photos older than 7 days (FR3.6). */
    async cleanup(now = new Date()) {
      const stuckBefore = new Date(now.getTime() - RECEIPT_STUCK_MS).toISOString();
      const photoBefore = new Date(now.getTime() - RECEIPT_PHOTO_TTL_MS);
      let stuckFailed = 0;
      for (const receipt of await repos.receipts.listInStatusCreatedBefore('processing', stuckBefore)) {
        await fail(receipt.householdId, receipt.id, 'stuck');
        stuckFailed += 1;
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
