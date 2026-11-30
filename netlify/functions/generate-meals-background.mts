/**
 * Background function (`-background` suffix): generates meal ideas for one pending
 * request (FR5). The AI call itself times out after 30 s (FR5.6); failures are logged
 * and recorded on the request as `failed`.
 */
import { z } from 'zod';
import { getProductionContainer, reportToMonitoring } from '../../server/container.ts';
import { consoleLogger } from '../../server/logger.ts';

const jobSchema = z.object({ mealId: z.uuid(), householdId: z.uuid(), userId: z.uuid() });

export default async function handler(request: Request): Promise<void> {
  let job: z.infer<typeof jobSchema>;
  try {
    job = jobSchema.parse(await request.json());
  } catch (error) {
    consoleLogger.log('warn', 'Meal job rejected: invalid payload', { error });
    return;
  }
  try {
    const container = getProductionContainer();
    await container.servicesFor(new URL(request.url).origin).meals.generate(job);
  } catch (error) {
    consoleLogger.log('error', 'Meal job failed', { mealId: job.mealId, error });
    await reportToMonitoring(error);
  }
}
