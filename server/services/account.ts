/**
 * Account deletion (FR8.2). Order: the household's stored photos, then the household
 * (the database cascade removes items, receipts and lines, lists, meal ideas, intents,
 * events and AI usage), then the auth user. Login is refused for a user without a
 * household, so a failure after the household step still leaves the account unusable;
 * every failure is raised to the caller and logged by the HTTP layer.
 */
import type { Actor, AuthProvider, FileStorage, Repositories } from '../ports.ts';

export interface AccountService {
  deleteAccount(actor: Actor): Promise<void>;
}

export function createAccountService(repos: Repositories, storage: FileStorage, auth: AuthProvider): AccountService {
  return {
    async deleteAccount(actor) {
      const photos = await storage.list(`${actor.householdId}/`);
      await storage.delete(photos);
      await repos.households.delete(actor.householdId);
      await auth.deleteUser(actor.userId);
    },
  };
}
