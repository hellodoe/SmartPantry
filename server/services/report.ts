/**
 * Pilot report (FR9.2): pure functions over event rows, no database access.
 * Seeded sample items log no event (R-01), so they never count as "first value" (A5).
 */
import { ACTIVITY_EVENT_TYPES } from '../../shared/domain.ts';
import type { EventRow } from '../../shared/types.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReportRange {
  /** Inclusive ISO timestamp. */
  from: string;
  /** Inclusive ISO timestamp. */
  to: string;
}

export interface WeeklyActivity {
  start: string;
  end: string;
  activeUsers: number;
}

export interface PilotReport {
  range: ReportRange;
  /** Accounts with a first login on or before the end of the range. */
  loggedInUsers: number;
  /** Active users per 7-day period starting at `from`. */
  weeklyActive: WeeklyActivity[];
  /** Users whose 14 days ended by `to`, and how many were active in days 8-14. */
  retention: { eligibleUsers: number; activeInSecondWeek: number; share: number | null };
  /** Distinct users with an "I'd subscribe" click inside the range. */
  intentUsers: number;
  /** Minutes from first login to the first added item, per user (null: none yet). */
  timeToFirstValue: Array<{ userId: string; minutes: number | null }>;
}

const time = (iso: string): number => new Date(iso).getTime();

/** First login time per user, considering events up to `to`. */
export function firstLogins(events: EventRow[], to: string): Map<string, number> {
  const logins = new Map<string, number>();
  for (const event of events) {
    if (event.type !== 'first_login' || event.createdAt > to) continue;
    const at = time(event.createdAt);
    const current = logins.get(event.userId);
    if (current === undefined || at < current) logins.set(event.userId, at);
  }
  return logins;
}

function isActivity(event: EventRow): boolean {
  return ACTIVITY_EVENT_TYPES.includes(event.type);
}

function activeUsersBetween(events: EventRow[], startMs: number, endMs: number): Set<string> {
  const users = new Set<string>();
  for (const event of events) {
    const at = time(event.createdAt);
    if (isActivity(event) && at >= startMs && at < endMs) users.add(event.userId);
  }
  return users;
}

export function weeklyActive(events: EventRow[], range: ReportRange): WeeklyActivity[] {
  const weeks: WeeklyActivity[] = [];
  const endOfRange = time(range.to);
  for (let start = time(range.from); start <= endOfRange; start += 7 * DAY_MS) {
    const end = Math.min(start + 7 * DAY_MS, endOfRange + 1);
    weeks.push({
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      activeUsers: activeUsersBetween(events, start, end).size,
    });
  }
  return weeks;
}

/** Share of users active in the last 7 days of their own first 14 days. */
export function retention(events: EventRow[], logins: Map<string, number>, to: string): PilotReport['retention'] {
  let eligibleUsers = 0;
  let activeInSecondWeek = 0;
  for (const [userId, first] of logins) {
    if (first + 14 * DAY_MS > time(to)) continue;
    eligibleUsers += 1;
    const own = events.filter((event) => event.userId === userId);
    if (activeUsersBetween(own, first + 7 * DAY_MS, first + 14 * DAY_MS).size > 0) activeInSecondWeek += 1;
  }
  return { eligibleUsers, activeInSecondWeek, share: eligibleUsers === 0 ? null : activeInSecondWeek / eligibleUsers };
}

export function timeToFirstValue(events: EventRow[], logins: Map<string, number>): PilotReport['timeToFirstValue'] {
  return [...logins].map(([userId, first]) => {
    const added = events
      .filter((event) => event.userId === userId && event.type === 'food_item_added' && time(event.createdAt) >= first)
      .map((event) => time(event.createdAt));
    const earliest = added.length > 0 ? Math.min(...added) : null;
    return { userId, minutes: earliest === null ? null : Math.round((earliest - first) / 60000) };
  });
}

export function computePilotReport(events: EventRow[], range: ReportRange): PilotReport {
  const inScope = events.filter((event) => event.createdAt <= range.to);
  const logins = firstLogins(inScope, range.to);
  const intentUsers = new Set(
    inScope
      .filter((event) => event.type === 'subscription_intent_clicked' && event.createdAt >= range.from)
      .map((event) => event.userId),
  );
  return {
    range,
    loggedInUsers: logins.size,
    weeklyActive: weeklyActive(inScope, range),
    retention: retention(inScope, logins, range.to),
    intentUsers: intentUsers.size,
    timeToFirstValue: timeToFirstValue(inScope, logins),
  };
}
