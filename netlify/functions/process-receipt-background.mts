/**
 * Background function (`-background` suffix): reads one uploaded receipt with the AI
 * and stores its lines for review (FR3.2). Netlify answers 202 immediately; failures
 * are logged and recorded on the receipt as `failed`.
 */
import { z } from 'zod';
import { getProductionContainer, reportToMonitoring } from '../../server/container.ts';
import { consoleLogger } from '../../server/logger.ts';

const jobSchema = z.object({ receiptId: z.uuid(), householdId: z.uuid() });

export default async function handler(request: Request): Promise<void> {
  let job: z.infer<typeof jobSchema>;
  try {
    job = jobSchema.parse(await request.json());
  } catch (error) {
    consoleLogger.log('warn', 'Receipt job rejected: invalid payload', { error });
    return;
  }
  try {
    const container = getProductionContainer();
    await container.servicesFor(new URL(request.url).origin).receipts.process(job);
  } catch (error) {
    consoleLogger.log('error', 'Receipt job failed', { receiptId: job.receiptId, error });
    await reportToMonitoring(error);
  }
}
