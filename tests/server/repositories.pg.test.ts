/**
 * The repository contract against a real Postgres database with
 * `supabase/migrations/0001_init.sql` applied. Skipped unless `TEST_DATABASE_URL` is set.
 * Every case runs in a transaction that is rolled back, so the database is left as found.
 */
import { afterAll, describe, it } from 'vitest';
import postgres from 'postgres';
import { createPgRepositories } from '../../server/adapters/postgres/repositories.ts';
import type { Repositories } from '../../server/ports.ts';
import {
  crossHouseholdCase,
  failedWithPhotoCase,
  householdCascadeCase,
  itemCrudCase,
  receiptTransitionCase,
} from './repository-cases.ts';

const url = process.env.TEST_DATABASE_URL;
const sql = url ? postgres(url, { max: 1 }) : null;

class Rollback extends Error {}

async function inRolledBackTransaction(run: (repos: Repositories) => Promise<void>): Promise<void> {
  if (!sql) throw new Error('TEST_DATABASE_URL is not set');
  try {
    await sql.begin(async (tx) => {
      await run(createPgRepositories(tx));
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

describe.skipIf(!url)('Postgres repositories', () => {
  afterAll(async () => {
    await sql?.end();
  });

  it('creates, reads, filters, updates and deletes items', async () => {
    await inRolledBackTransaction(itemCrudCase);
  });

  it('returns nothing for a record fetched with another household id (FR1.3)', async () => {
    await inRolledBackTransaction(crossHouseholdCase);
  });

  it('cascades a household deletion to its own records only (FR8.2)', async () => {
    await inRolledBackTransaction(householdCascadeCase);
  });

  it('changes a receipt status only from the status it is still in (R-11)', async () => {
    await inRolledBackTransaction(receiptTransitionCase);
  });

  it('lists only failed receipts that still hold a photo (R-19)', async () => {
    await inRolledBackTransaction(failedWithPhotoCase);
  });
});
