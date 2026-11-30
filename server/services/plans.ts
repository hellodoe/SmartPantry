/**
 * Plans page (FR7). No checkout and no payment: paid plans only collect an
 * "I'd subscribe" intent, counted once per user per plan (FR7.2).
 */
import { PLAN_CATALOGUE, type Plan } from '../../shared/domain.ts';
import type { Actor, Repositories } from '../ports.ts';
import type { EventService } from './events.ts';

export interface PlanService {
  catalogue(): typeof PLAN_CATALOGUE;
  /** Returns `recorded: false` when this user already asked for this plan. */
  registerIntent(actor: Actor, plan: Plan): Promise<{ recorded: boolean }>;
}

export function createPlanService(repos: Repositories, events: EventService): PlanService {
  return {
    catalogue() {
      return PLAN_CATALOGUE;
    },
    async registerIntent(actor, plan) {
      const recorded = await repos.intents.add({ userId: actor.userId, householdId: actor.householdId, plan });
      if (recorded) await events.record(actor, 'subscription_intent_clicked');
      return { recorded };
    },
  };
}
