/**
 * `Jobs` that run the work in this process: awaited (tests) or fire-and-forget
 * (local development). Failures in fire-and-forget mode are logged, never dropped.
 */
import type { Logger } from '../logger.ts';
import type { Jobs, MealJob, ReceiptJob } from '../ports.ts';

export interface JobHandlers {
  processReceipt(job: ReceiptJob): Promise<void>;
  generateMeals(job: MealJob): Promise<void>;
}

export function createInlineJobs(handlers: () => JobHandlers, options: { background: boolean; logger: Logger }): Jobs {
  function run(name: string, work: () => Promise<void>): Promise<void> {
    if (!options.background) return work();
    void work().catch((error: unknown) => options.logger.log('error', `Background job ${name} failed`, { error }));
    return Promise.resolve();
  }
  return {
    processReceipt: (job) => run('processReceipt', () => handlers().processReceipt(job)),
    generateMeals: (job) => run('generateMeals', () => handlers().generateMeals(job)),
  };
}
