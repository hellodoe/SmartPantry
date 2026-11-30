/**
 * Product events (FR9.1). Stored in our own database; no external analytics.
 */
import type { EventType } from '../../shared/domain.ts';
import type { Actor, Repositories } from '../ports.ts';

export interface EventService {
  record(actor: Actor, type: EventType): Promise<void>;
  /** Records `first_login` only the first time a user logs in. */
  recordFirstLogin(actor: Actor): Promise<void>;
}

export function createEventService(repos: Repositories): EventService {
  return {
    async record(actor, type) {
      await repos.events.add({ householdId: actor.householdId, userId: actor.userId, type });
    },
    async recordFirstLogin(actor) {
      if (await repos.events.exists(actor.userId, 'first_login')) return;
      await repos.events.add({ householdId: actor.householdId, userId: actor.userId, type: 'first_login' });
    },
  };
}
