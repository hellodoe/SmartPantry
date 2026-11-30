/**
 * Creates pilot accounts (FR1.2, R-03): `pilot01@<SEED_EMAIL_DOMAIN>` ... with a generated
 * password, one household each, and 12 sample items (4 expiring within 7 days).
 * Accounts that already exist are skipped, so re-running with a higher `--count` only
 * adds the missing ones. Credentials are printed once and never stored.
 *
 * Usage: npm run seed -- --count 5
 */
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import postgres from 'postgres';
import { normalizeName, todayInBucharest } from '../shared/domain.ts';
import { createPgRepositories } from '../server/adapters/postgres/repositories.ts';
import { SupabaseAuthProvider } from '../server/adapters/supabase-auth.ts';
import { requireEnv } from '../server/container.ts';
import { sampleItems } from '../server/services/sample-items.ts';
import type { Repositories } from '../server/ports.ts';

const DEFAULT_COUNT = 5;
const MAX_COUNT = 99;

function readCount(): number {
  const { values } = parseArgs({ options: { count: { type: 'string' } } });
  const count = values.count === undefined ? DEFAULT_COUNT : Number(values.count);
  if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) {
    throw new Error(`--count must be a whole number from 1 to ${MAX_COUNT}`);
  }
  return count;
}

async function seedHousehold(repos: Repositories, userId: string): Promise<void> {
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

async function main(): Promise<void> {
  const count = readCount();
  const env = requireEnv(['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SEED_EMAIL_DOMAIN'] as const);
  const auth = new SupabaseAuthProvider({ url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY });
  const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false });
  const repos = createPgRepositories(sql);
  const created: Array<{ email: string; password: string }> = [];
  try {
    const existing = await auth.listUserEmails();
    for (let index = 1; index <= count; index += 1) {
      const email = `pilot${String(index).padStart(2, '0')}@${env.SEED_EMAIL_DOMAIN}`.toLowerCase();
      if (existing.has(email)) {
        console.log(`skip    ${email} (already exists)`);
        continue;
      }
      const password = randomBytes(12).toString('base64url');
      const userId = await auth.createUser(email, password);
      try {
        await seedHousehold(repos, userId);
      } catch (error) {
        await auth.deleteUser(userId);
        throw new Error(`Seeding ${email} failed; the account was removed again`, { cause: error });
      }
      created.push({ email, password });
    }
  } finally {
    await sql.end();
  }
  if (created.length === 0) {
    console.log('No new accounts were needed.');
    return;
  }
  console.log('\nNew pilot accounts (shown once, hand them over securely):');
  for (const account of created) console.log(`${account.email}\t${account.password}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  process.exitCode = 1;
});
