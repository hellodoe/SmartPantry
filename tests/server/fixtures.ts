/**
 * Per-test factory: an independent in-memory store with two households (A and B), each
 * with a user, a token and a few items, plus a fake AI. Tests share no state.
 */
import { createMemoryAuth, type MemoryAuthProvider } from '../../server/adapters/memory/auth.ts';
import { createMemoryRepositories } from '../../server/adapters/memory/repositories.ts';
import { createMemoryStorage, type MemoryFileStorage } from '../../server/adapters/memory/storage.ts';
import { AiRecipeSource } from '../../server/adapters/ai-recipe-source.ts';
import { createInlineJobs } from '../../server/adapters/inline-jobs.ts';
import { silentLogger } from '../../server/logger.ts';
import {
  AiError,
  type Actor,
  type AiProvider,
  type AiUsage,
  type ExtractedLine,
  type MealIdeasPayload,
  type RawMealIdea,
  type ReceiptImage,
  type Repositories,
} from '../../server/ports.ts';
import { createServices, type Services } from '../../server/services/index.ts';
import type { FoodItem } from '../../shared/types.ts';
import type { FoodItemCreateInput } from '../../shared/schemas.ts';

export const FAKE_USAGE: AiUsage = { model: 'fake-model', inputTokens: 120, outputTokens: 80 };

/** Fake `AiProvider`: returns fixed lines and ideas, or throws, and records what it was sent. */
export class FakeAi implements AiProvider {
  receiptLines: ExtractedLine[] = [
    { name: 'Lapte 1,5%', quantity: 1, unit: 'l', price: 7.5, confidence: 0.95, suggestedCategory: 'dairy', isFood: true },
    { name: 'Pâine albă', quantity: null, unit: null, price: 4.2, confidence: 0.8, suggestedCategory: 'bakery', isFood: true },
    { name: 'Pungă', quantity: 1, unit: 'pcs', price: 0.5, confidence: 0.9, suggestedCategory: null, isFood: false },
  ];
  mealIdeas: RawMealIdea[] = [
    idea('Omletă cu brânză', ['Ouă', 'Brânză', 'Sare']),
    idea('Paste cu roșii', ['Paste', 'Roșii', 'Busuioc']),
    idea('Salată de iaurt', ['Iaurt', 'Castraveți']),
  ];
  failWith: AiError | null = null;
  receiptCalls: ReceiptImage[] = [];
  mealCalls: MealIdeasPayload[] = [];

  async readReceipt(image: ReceiptImage) {
    this.receiptCalls.push(image);
    if (this.failWith) throw this.failWith;
    return { lines: structuredClone(this.receiptLines), usage: FAKE_USAGE };
  }

  async generateMealIdeas(payload: MealIdeasPayload) {
    this.mealCalls.push(structuredClone(payload));
    if (this.failWith) throw this.failWith;
    return { ideas: structuredClone(this.mealIdeas), usage: FAKE_USAGE };
  }
}

export function idea(title: string, ingredients: string[]): RawMealIdea {
  return {
    title,
    ingredients: ingredients.map((name) => ({ name, quantity: 1, unit: 'pcs' })),
    steps: ['Pregătește ingredientele.', 'Gătește.'],
  };
}

export interface Member {
  actor: Actor;
  email: string;
  password: string;
  token: string;
  items: FoodItem[];
}

export interface Fixture {
  repos: Repositories;
  storage: MemoryFileStorage;
  auth: MemoryAuthProvider;
  ai: FakeAi;
  services: Services;
  a: Member;
  b: Member;
}

export const sampleItem = (overrides: Partial<FoodItemCreateInput> = {}): FoodItemCreateInput => ({
  name: 'Lapte',
  category: 'dairy',
  quantity: 1,
  unit: 'l',
  expiryDate: null,
  location: 'fridge',
  ...overrides,
});

async function createMember(fixture: Omit<Fixture, 'a' | 'b'>, label: string): Promise<Member> {
  const email = `${label}@example.test`;
  const password = `pw-${label}-${Math.random().toString(36).slice(2)}`;
  const userId = fixture.auth.addUser(email, password);
  const householdId = await fixture.repos.households.createForUser(userId);
  const actor = { userId, householdId };
  const items = [
    await fixture.services.inventory.add(actor, sampleItem({ name: 'Ouă', category: 'other', quantity: 10, unit: 'pcs' })),
    await fixture.services.inventory.add(actor, sampleItem({ name: 'Brânză', quantity: 300, unit: 'g' })),
  ];
  return { actor, email, password, token: fixture.auth.issueToken(userId), items };
}

export async function createFixture(): Promise<Fixture> {
  const repos = createMemoryRepositories();
  const storage = createMemoryStorage();
  const auth = createMemoryAuth();
  const ai = new FakeAi();
  let services!: Services;
  const jobs = createInlineJobs(
    () => ({ processReceipt: (job) => services.receipts.process(job), generateMeals: (job) => services.meals.generate(job) }),
    { background: false, logger: silentLogger },
  );
  services = createServices({ repos, storage, auth, ai, recipes: new AiRecipeSource(ai), jobs, logger: silentLogger });
  const base = { repos, storage, auth, ai, services };
  const a = await createMember(base, 'household-a');
  const b = await createMember(base, 'household-b');
  return { ...base, a, b };
}

/** A tiny valid-looking JPEG payload (content is irrelevant to the fake AI). */
export const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

export function aiFailure(): AiError {
  return new AiError('unavailable', 'fake outage');
}
