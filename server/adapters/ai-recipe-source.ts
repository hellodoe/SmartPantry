/**
 * `RecipeSource` backed by the `AiProvider` (NFR7, Q4). A web-recipe source can replace
 * it later without touching the meal service.
 */
import type { AiProvider, MealIdeasPayload, RawMealIdea, RecipeSource, AiUsage } from '../ports.ts';

export class AiRecipeSource implements RecipeSource {
  constructor(private readonly ai: AiProvider) {}

  async suggest(payload: MealIdeasPayload): Promise<{ ideas: RawMealIdea[]; usage: AiUsage | null }> {
    const { ideas, usage } = await this.ai.generateMealIdeas(payload);
    return { ideas, usage };
  }
}
