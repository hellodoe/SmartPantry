/**
 * `AnthropicAiProvider` with an injected fake SDK client: no network, no API key.
 * Covers parsing and usage (NFR11), typed failures, request minimisation (NFR8) and
 * the "not printed stays null" instruction (FR3.3).
 */
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { AnthropicAiProvider, DEFAULT_AI_MODEL } from '../../server/adapters/anthropic-ai.ts';
import { AiError, type ReceiptImage } from '../../server/ports.ts';
import { MEAL_TIMEOUT_MS } from '../../shared/domain.ts';

interface FakeResponse {
  model: string;
  stop_reason: string;
  content: { type: string; text?: string }[];
  usage: { input_tokens: number; output_tokens: number };
}

function response(overrides: Partial<FakeResponse> = {}): FakeResponse {
  return {
    model: DEFAULT_AI_MODEL,
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: '{}' }],
    usage: { input_tokens: 1500, output_tokens: 300 },
    ...overrides,
  };
}

const textResponse = (json: unknown, overrides: Partial<FakeResponse> = {}) =>
  response({ content: [{ type: 'text', text: typeof json === 'string' ? json : JSON.stringify(json) }], ...overrides });

function fakeClient(result: FakeResponse | Error) {
  const create = vi.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  });
  const client = { beta: { messages: { create } } } as unknown as Anthropic;
  return { client, create };
}

const IMAGE: ReceiptImage = { mediaType: 'image/jpeg', base64: '/9j/4AAQSkZJRg==' };

const VALID_RECEIPT = {
  lines: [
    { name: 'Lapte', quantity: 1, unit: 'l', price: 7.5, confidence: 0.93, suggestedCategory: 'dairy', isFood: true },
    { name: 'Pâine', quantity: null, unit: null, price: null, confidence: null, suggestedCategory: 'bakery', isFood: true },
  ],
};

async function failureOf(promise: Promise<unknown>): Promise<AiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AiError) return error;
    throw error;
  }
  throw new Error('expected an AiError');
}

describe('AnthropicAiProvider.readReceipt', () => {
  it('parses a valid structured answer and returns the token usage (NFR11, FR3.3)', async () => {
    const { client } = fakeClient(textResponse(VALID_RECEIPT));
    const provider = new AnthropicAiProvider({ client });

    const result = await provider.readReceipt(IMAGE);

    expect(result.lines).toEqual(VALID_RECEIPT.lines);
    expect(result.usage).toEqual({ model: DEFAULT_AI_MODEL, inputTokens: 1500, outputTokens: 300 });
  });

  it('turns stop_reason "refusal" into a typed failure that still carries the usage', async () => {
    const { client } = fakeClient(textResponse(VALID_RECEIPT, { stop_reason: 'refusal' }));
    const provider = new AnthropicAiProvider({ client });

    const error = await failureOf(provider.readReceipt(IMAGE));

    expect(error.kind).toBe('refused');
    expect(error.usage).toEqual({ model: DEFAULT_AI_MODEL, inputTokens: 1500, outputTokens: 300 });
  });

  it('turns an answer that is not JSON into a typed invalid_output failure', async () => {
    const { client } = fakeClient(textResponse('Here are the lines: Lapte, Pâine'));
    const provider = new AnthropicAiProvider({ client });

    const error = await failureOf(provider.readReceipt(IMAGE));

    expect(error.kind).toBe('invalid_output');
    expect(error.usage?.inputTokens).toBe(1500);
  });

  it('turns valid JSON of the wrong shape into a typed invalid_output failure', async () => {
    const { client } = fakeClient(textResponse({ lines: [{ name: 'Lapte' }] }));
    const provider = new AnthropicAiProvider({ client });

    expect((await failureOf(provider.readReceipt(IMAGE))).kind).toBe('invalid_output');
  });

  it('maps an SDK timeout to a typed timeout failure', async () => {
    const { client } = fakeClient(new Anthropic.APIConnectionTimeoutError());
    const provider = new AnthropicAiProvider({ client });

    expect((await failureOf(provider.readReceipt(IMAGE))).kind).toBe('timeout');
  });

  it('sends only the image and the instruction text, with no user data (NFR8, FR3.3)', async () => {
    const { client, create } = fakeClient(textResponse(VALID_RECEIPT));
    const provider = new AnthropicAiProvider({ client, model: 'test-model' });

    await provider.readReceipt(IMAGE);

    expect(create).toHaveBeenCalledTimes(1);
    const [body] = create.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(Object.keys(body).sort()).toEqual(['betas', 'fallbacks', 'max_tokens', 'messages', 'model', 'output_config']);
    expect(body.model).toBe('test-model');
    expect(body.fallbacks).toBe('default');

    const messages = body.messages as { role: string; content: { type: string; text?: string; source?: unknown }[] }[];
    expect(messages).toHaveLength(1);
    expect(messages[0]!.role).toBe('user');
    const content = messages[0]!.content;
    expect(content.map((block) => block.type)).toEqual(['image', 'text']);
    expect(content[0]!.source).toEqual({ type: 'base64', media_type: 'image/jpeg', data: IMAGE.base64 });
    expect(Object.keys(content[1]!).sort()).toEqual(['text', 'type']);
    // FR3.3: values not printed on the receipt stay null.
    expect(content[1]!.text).toContain('if a value is not printed, use null');
  });
});

describe('AnthropicAiProvider.generateMealIdeas', () => {
  it('parses the ideas, returns the usage and uses one 30 s attempt (FR5.6, NFR11)', async () => {
    const ideas = [
      { title: 'Omletă', ingredients: [{ name: 'Ouă', quantity: 3, unit: 'pcs' }], steps: ['Bate ouăle.', 'Prăjește.'] },
    ];
    const { client, create } = fakeClient(textResponse({ ideas }));
    const provider = new AnthropicAiProvider({ client });

    const result = await provider.generateMealIdeas({
      servings: 2,
      timeMinutes: 30,
      items: [{ name: 'Ouă', quantity: 10, unit: 'pcs', urgency: 'soon' }],
    });

    expect(result.ideas).toEqual(ideas);
    expect(result.usage.outputTokens).toBe(300);
    const [, options] = create.mock.calls[0] as unknown as [unknown, { timeout: number; maxRetries: number }];
    expect(options).toEqual({ timeout: MEAL_TIMEOUT_MS, maxRetries: 0 });
  });
});
