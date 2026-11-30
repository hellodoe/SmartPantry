/**
 * `Jobs` that start Netlify background functions (FR3.2, FR5.6). The background
 * function answers 202 at once and keeps running. The workers only act on records that
 * are still waiting (`uploaded` receipts, `pending` meal requests), so a repeated or
 * forged call cannot reprocess anything or reveal data.
 */
import type { Jobs, MealJob, ReceiptJob } from '../ports.ts';

async function start(origin: string, functionName: string, body: ReceiptJob | MealJob): Promise<void> {
  const response = await fetch(`${origin}/.netlify/functions/${functionName}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Starting ${functionName} failed: HTTP ${response.status}`);
  }
}

export function createNetlifyJobs(origin: string): Jobs {
  return {
    processReceipt: (job) => start(origin, 'process-receipt-background', job),
    generateMeals: (job) => start(origin, 'generate-meals-background', job),
  };
}
