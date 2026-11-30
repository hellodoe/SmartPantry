import { describe, it } from 'vitest';
import { createMemoryRepositories } from '../../server/adapters/memory/repositories.ts';
import { crossHouseholdCase, householdCascadeCase, itemCrudCase } from './repository-cases.ts';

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
});
