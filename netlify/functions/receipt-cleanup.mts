/**
 * Scheduled daily: deletes receipt photos older than 7 days and fails receipts stuck
 * in processing (FR3.6, R-07). Extracted lines are kept.
 */
import type { Config } from '@netlify/functions';
import { getProductionContainer, reportToMonitoring } from '../../server/container.ts';
import { consoleLogger } from '../../server/logger.ts';

export default async function handler(request: Request): Promise<Response> {
  try {
    const container = getProductionContainer();
    const result = await container.servicesFor(new URL(request.url).origin).receipts.cleanup();
    consoleLogger.log('info', 'Receipt cleanup finished', { ...result });
    return new Response(null, { status: 204 });
  } catch (error) {
    consoleLogger.log('error', 'Receipt cleanup failed', { error });
    await reportToMonitoring(error);
    return new Response(null, { status: 500 });
  }
}

export const config: Config = {
  schedule: '@daily',
};
