/**
 * NFR11: every AI call records its purpose and the token usage the provider reports.
 */
import type { AiPurpose } from '../../shared/types.ts';
import type { AiUsage, Repositories } from '../ports.ts';

export async function recordAiUsage(
  repos: Repositories,
  householdId: string,
  purpose: AiPurpose,
  usage: AiUsage | null,
): Promise<void> {
  if (!usage) return;
  await repos.aiUsage.add({
    householdId,
    purpose,
    model: usage.model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
  });
}
