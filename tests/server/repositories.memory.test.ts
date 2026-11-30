import { describe, it } from 'vitest';
import { createMemoryRepositories } from '../../server/adapters/memory/repositories.ts';
import {
  crossHouseholdCase,
  failedWithPhotoCase,
  householdCascadeCase,
  itemCrudCase,
  receiptTransitionCase,
} from './repository-cases.ts';

describe('in-memory repositories', () => {
  it('creates, reads, filters, updates and deletes items', async () => {
    await itemCrudCase(createMemoryRepositories());
  });

  it('returns nothing for a record fetched with another household id (FR1.3)', async () => {
    await crossHouseholdCase(createMemoryRepositories());
  });

  it('cascades a household deletion to its own records only (FR8.2)', async () => {
    await householdCascadeCase(createMemoryRepositories());
  });

  it('changes a receipt status only from the status it is still in (R-11)', async () => {
    await receiptTransitionCase(createMemoryRepositories());
  });

  it('lists only failed receipts that still hold a photo (R-19)', async () => {
    await failedWithPhotoCase(createMemoryRepositories());
  });
});
