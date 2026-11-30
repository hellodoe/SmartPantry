/**
 * Composition root: the only place that picks adapter implementations (NFR7).
 *
 * - `production` (Netlify functions): Postgres, Supabase Auth and Storage, Claude, and
 *   Netlify background functions. Every required environment variable must be set;
 *   a missing one fails fast with a `ConfigError` naming it.
 * - `dev-memory` (local `npm run dev` without a database): in-memory adapters, inline
 *   background jobs, and Claude only when `ANTHROPIC_API_KEY` is set. A demo account
 *   with a random password is created and printed once.
 */
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import * as Sentry from '@sentry/node';
import { normalizeName, todayInBucharest } from '../shared/domain.ts';
import { AiRecipeSource } from './adapters/ai-recipe-source.ts';
import { AnthropicAiProvider, UnavailableAiProvider } from './adapters/anthropic-ai.ts';
import { createInlineJobs } from './adapters/inline-jobs.ts';
import { createMemoryAuth } from './adapters/memory/auth.ts';
import { createMemoryRepositories } from './adapters/memory/repositories.ts';
import { createMemoryStorage } from './adapters/memory/storage.ts';
import { createNetlifyJobs } from './adapters/netlify-jobs.ts';
import { createPgRepositories } from './adapters/postgres/repositories.ts';
import { SupabaseAuthProvider } from './adapters/supabase-auth.ts';
import { SupabaseFileStorage } from './adapters/supabase-storage.ts';
import { ConfigError } from './errors.ts';
import { createApp } from './http/app.ts';
import { consoleLogger, type Logger } from './logger.ts';
import type { AiProvider, AuthProvider, FileStorage, Jobs, Repositories } from './ports.ts';
import { createServices, type Services } from './services/index.ts';
import { sampleItems } from './services/sample-items.ts';

export type ContainerMode = 'production' | 'dev-memory';

export interface Container {
  repos: Repositories;
  auth: AuthProvider;
  storage: FileStorage;
  ai: AiProvider;
  logger: Logger;
  servicesFor(origin: string): Services;
  app: { handle(request: Request): Promise<Response> };
  reportError(error: unknown, requestId?: string): Promise<void>;
}

const PRODUCTION_ENV = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'ANTHROPIC_API_KEY'] as const;

/** Reads required variables, failing with every missing name at once. */
export function requireEnv<K extends string>(names: readonly K[]): Record<K, string> {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length > 0) throw new ConfigError(`Missing environment variables: ${missing.join(', ')}`);
  return Object.fromEntries(names.map((name) => [name, process.env[name]!])) as Record<K, string>;
}

function createReporter(logger: Logger): Container['reportError'] {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return async () => {};
  Sentry.init({ dsn, environment: process.env.CONTEXT ?? 'production' });
  return async (error, requestId) => {
    Sentry.captureException(error, requestId ? { tags: { requestId } } : undefined);
    const flushed = await Sentry.flush(2000);
    if (!flushed) logger.log('warn', 'Sentry flush timed out', { requestId });
  };
}

function aiModel(): string | undefined {
  return process.env.AI_MODEL || undefined;
}

interface Parts {
  repos: Repositories;
  auth: AuthProvider;
  storage: FileStorage;
  ai: AiProvider;
  jobsFor(origin: string, services: () => Services): Jobs;
}

function productionParts(): Parts {
  const env = requireEnv(PRODUCTION_ENV);
  return {
    repos: createPgRepositories(postgres(env.DATABASE_URL, { max: 1, prepare: false })),
    auth: new SupabaseAuthProvider({ url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY }),
    storage: new SupabaseFileStorage({ url: env.SUPABASE_URL, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY }),
    ai: new AnthropicAiProvider({ model: aiModel() }),
    jobsFor: (origin) => createNetlifyJobs(origin),
  };
}

function devMemoryParts(logger: Logger): Parts {
  const repos = createMemoryRepositories();
  const auth = createMemoryAuth();
  const email = 'demo@example.test';
  const password = randomBytes(9).toString('base64url');
  const userId = auth.addUser(email, password);
  void seedDemoHousehold(repos, userId).catch((error: unknown) => logger.log('error', 'Demo seed failed', { error }));
  console.log(`[dev-memory] Demo account: ${email} / ${password} (in-memory, lost on restart)`);
  return {
    repos,
    auth,
    storage: createMemoryStorage(),
    ai: process.env.ANTHROPIC_API_KEY ? new AnthropicAiProvider({ model: aiModel() }) : new UnavailableAiProvider(),
    jobsFor: (_origin, services) =>
      createInlineJobs(() => ({ processReceipt: (job) => services().receipts.process(job), generateMeals: (job) => services().meals.generate(job) }), {
        background: true,
        logger,
      }),
  };
}

async function seedDemoHousehold(repos: Repositories, userId: string): Promise<void> {
  const householdId = await repos.households.createForUser(userId);
  for (const item of sampleItems(todayInBucharest())) {
    await repos.items.create({
      householdId,
      name: item.name,
      nameNormalized: normalizeName(item.name),
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      expiryDate: item.expiryDate ?? null,
      location: item.location ?? null,
      status: 'active',
    });
  }
}

export function createContainer(mode: ContainerMode, logger: Logger = consoleLogger): Container {
  const parts = mode === 'production' ? productionParts() : devMemoryParts(logger);
  const recipes = new AiRecipeSource(parts.ai);
  const reportError = createReporter(logger);

  function servicesFor(origin: string): Services {
    let services!: Services;
    const jobs = parts.jobsFor(origin, () => services);
    services = createServices({ ...parts, recipes, jobs, logger });
    return services;
  }

  const app = createApp({ auth: parts.auth, repos: parts.repos, servicesFor, logger, reportError });
  return { ...parts, logger, servicesFor, app, reportError };
}

let productionContainer: Container | null = null;

/** One container per function instance, reused across invocations. */
export function getProductionContainer(): Container {
  productionContainer ??= createContainer('production');
  return productionContainer;
}

/** For function-level catch blocks: reports to Sentry when possible, logs when not. */
export async function reportToMonitoring(error: unknown): Promise<void> {
  try {
    await getProductionContainer().reportError(error);
  } catch (reportFailure) {
    consoleLogger.log('warn', 'Could not report the error to monitoring', { error: reportFailure });
  }
}
