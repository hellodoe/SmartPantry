/**
 * `AiProvider` over Anthropic Claude (`@anthropic-ai/sdk`), model `claude-opus-5-5`
 * unless `AI_MODEL` overrides it. The key is read by the SDK from `ANTHROPIC_API_KEY`.
 *
 * - Structured JSON output (`output_config.format`), parsed and validated with zod.
 * - Server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`).
 * - `stop_reason` is checked before any content is read: `refusal` and `max_tokens` fail.
 * - Thinking is not configured (it cannot be disabled on this model); depth is set with
 *   `output_config.effort`. No forced tool choice, no assistant prefill.
 * - Only the receipt image, or the minimised meal payload, is sent (NFR8).
 * - Token usage is returned for `ai_usage` (NFR11), also on a failed response.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { BetaContentBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { z } from 'zod';
import { CATEGORIES, MEAL_TIMEOUT_MS } from '../../shared/domain.ts';
import {
  AiError,
  type AiProvider,
  type AiUsage,
  type ExtractedLine,
  type MealIdeasPayload,
  type RawMealIdea,
  type ReceiptImage,
} from '../ports.ts';

export const DEFAULT_AI_MODEL = 'claude-opus-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const RECEIPT_TIMEOUT_MS = 120_000;
const MAX_OUTPUT_TOKENS = 16_000;

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] });

/** JSON Schema sent to the model for receipts. */
const RECEIPT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['lines'],
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'quantity', 'unit', 'price', 'confidence', 'suggestedCategory', 'isFood'],
        properties: {
          name: { type: 'string' },
          quantity: nullable({ type: 'number' }),
          unit: nullable({ type: 'string' }),
          price: nullable({ type: 'number' }),
          confidence: nullable({ type: 'number' }),
          suggestedCategory: nullable({ type: 'string', enum: [...CATEGORIES] }),
          isFood: { type: 'boolean' },
        },
      },
    },
  },
} as const;

/** JSON Schema sent to the model for meal ideas. */
const MEALS_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ideas'],
  properties: {
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'ingredients', 'steps'],
        properties: {
          title: { type: 'string' },
          ingredients: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'quantity', 'unit'],
              properties: {
                name: { type: 'string' },
                quantity: nullable({ type: 'number' }),
                unit: nullable({ type: 'string' }),
              },
            },
          },
          steps: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
} as const;

/** zod mirrors of the JSON Schemas: the model output is never trusted unvalidated. */
const receiptOutputSchema = z.object({
  lines: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().nullable(),
      unit: z.string().nullable(),
      price: z.number().nullable(),
      confidence: z.number().min(0).max(1).nullable().catch(null),
      suggestedCategory: z.enum(CATEGORIES).nullable().catch(null),
      isFood: z.boolean(),
    }),
  ),
});

const mealOutputSchema = z.object({
  ideas: z.array(
    z.object({
      title: z.string(),
      ingredients: z.array(z.object({ name: z.string(), quantity: z.number().nullable(), unit: z.string().nullable() })),
      steps: z.array(z.string()),
    }),
  ),
});

const RECEIPT_INSTRUCTIONS = [
  'This image is a Romanian shop receipt. Extract one entry per purchased product line.',
  'name: the product name in Romanian, cleaned of codes and abbreviations where the meaning is clear.',
  'quantity, unit and price: only values printed on the receipt; if a value is not printed, use null. Never invent or estimate a value.',
  'unit: one of pcs, g, kg, ml, l, pack when the printed unit maps to one of them, otherwise null.',
  'confidence: your confidence from 0 to 1 that the line was read correctly, or null.',
  'suggestedCategory: the best matching category from the allowed list, or null.',
  'isFood: false for non-food lines (bags, deposits, discounts, cleaning products, totals, VAT lines).',
  'Do not output any expiry date.',
].join('\n');

function mealInstructions(payload: MealIdeasPayload): string {
  return [
    'Propose between 3 and 5 meal ideas in Romanian for a household, using the pantry below.',
    `Servings: ${payload.servings}. Time available: at most ${payload.timeMinutes} minutes.`,
    'Prefer ingredients whose urgency is expired, urgent or soon, then ok, then none.',
    'For ingredients from the pantry, use the pantry name exactly as written. You may add a few common ingredients that are not in the pantry.',
    'Each idea has a short title, an ingredient list with quantity and unit (null when not applicable), and short numbered-free steps.',
    'No nutrition or medical advice.',
    'Pantry (JSON):',
    JSON.stringify(payload.items),
  ].join('\n');
}

interface CallOptions {
  content: BetaContentBlockParam[];
  schema: Record<string, unknown>;
  effort: 'low' | 'medium' | 'high';
  timeoutMs: number;
  maxRetries: number;
}

/** Maps SDK errors to `AiError`, most specific class first. Messages are never string-matched. */
function toAiError(error: unknown): AiError {
  if (error instanceof Anthropic.BadRequestError) return new AiError('bad_request', `AI request rejected (400): ${error.message}`);
  if (error instanceof Anthropic.AuthenticationError) return new AiError('auth', 'AI authentication failed (check ANTHROPIC_API_KEY)');
  if (error instanceof Anthropic.RateLimitError) return new AiError('rate_limited', 'AI rate limit reached');
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new AiError('timeout', 'AI request timed out');
  if (error instanceof Anthropic.APIConnectionError) return new AiError('unavailable', 'AI service unreachable');
  if (error instanceof Anthropic.APIError) return new AiError('unavailable', `AI service error (status ${String(error.status)})`);
  return new AiError('unavailable', error instanceof Error ? error.message : 'Unknown AI failure');
}

export interface AnthropicAiOptions {
  client?: Anthropic;
  model?: string;
}

export class AnthropicAiProvider implements AiProvider {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(options: AnthropicAiOptions = {}) {
    this.client = options.client ?? new Anthropic();
    this.model = options.model ?? DEFAULT_AI_MODEL;
  }

  /** One structured-output request; returns the parsed JSON and the usage. */
  private async call(options: CallOptions): Promise<{ json: unknown; usage: AiUsage }> {
    let response;
    try {
      response = await this.client.beta.messages.create(
        {
          model: this.model,
          max_tokens: MAX_OUTPUT_TOKENS,
          betas: [FALLBACK_BETA],
          fallbacks: 'default',
          output_config: { effort: options.effort, format: { type: 'json_schema', schema: options.schema } },
          messages: [{ role: 'user', content: options.content }],
        },
        { timeout: options.timeoutMs, maxRetries: options.maxRetries },
      );
    } catch (error) {
      throw toAiError(error);
    }

    const usage: AiUsage = {
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
    if (response.stop_reason === 'refusal') throw new AiError('refused', 'The model declined the request', usage);
    if (response.stop_reason === 'max_tokens') throw new AiError('truncated', 'The model output was cut off', usage);

    const textBlock = response.content.find((block) => block.type === 'text');
    if (!textBlock || textBlock.type !== 'text') throw new AiError('invalid_output', 'No text block in the response', usage);
    try {
      return { json: JSON.parse(textBlock.text) as unknown, usage };
    } catch {
      throw new AiError('invalid_output', 'The response was not valid JSON', usage);
    }
  }

  async readReceipt(image: ReceiptImage): Promise<{ lines: ExtractedLine[]; usage: AiUsage }> {
    const { json, usage } = await this.call({
      content: [
        { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } },
        { type: 'text', text: RECEIPT_INSTRUCTIONS },
      ],
      schema: RECEIPT_JSON_SCHEMA,
      effort: 'medium',
      timeoutMs: RECEIPT_TIMEOUT_MS,
      maxRetries: 1,
    });
    const parsed = receiptOutputSchema.safeParse(json);
    if (!parsed.success) throw new AiError('invalid_output', 'Receipt output failed validation', usage);
    return { lines: parsed.data.lines, usage };
  }

  /** FR5.6: one attempt within 30 s, so the user sees the error and a retry in time. */
  async generateMealIdeas(payload: MealIdeasPayload): Promise<{ ideas: RawMealIdea[]; usage: AiUsage }> {
    const { json, usage } = await this.call({
      content: [{ type: 'text', text: mealInstructions(payload) }],
      schema: MEALS_JSON_SCHEMA,
      effort: 'low',
      timeoutMs: MEAL_TIMEOUT_MS,
      maxRetries: 0,
    });
    const parsed = mealOutputSchema.safeParse(json);
    if (!parsed.success) throw new AiError('invalid_output', 'Meal output failed validation', usage);
    return { ideas: parsed.data.ideas, usage };
  }
}

/** Used when no AI key is configured in local development: every call fails clearly. */
export class UnavailableAiProvider implements AiProvider {
  async readReceipt(): Promise<never> {
    throw new AiError('unavailable', 'AI is not configured (ANTHROPIC_API_KEY missing)');
  }
  async generateMealIdeas(): Promise<never> {
    throw new AiError('unavailable', 'AI is not configured (ANTHROPIC_API_KEY missing)');
  }
}
