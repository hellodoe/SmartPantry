/**
 * Founder-run pilot report (FR9.2) over the product events in the database.
 * Dates are whole UTC days, both inclusive.
 *
 * Usage: npm run report -- --from 2026-03-01 --to 2026-03-31
 */
import { parseArgs } from 'node:util';
import postgres from 'postgres';
import { createPgRepositories } from '../server/adapters/postgres/repositories.ts';
import { requireEnv } from '../server/container.ts';
import { computePilotReport, type PilotReport } from '../server/services/report.ts';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function readRange(): { from: string; to: string } {
  const { values } = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' } } });
  if (!values.from || !values.to || !ISO_DATE.test(values.from) || !ISO_DATE.test(values.to)) {
    throw new Error('Usage: npm run report -- --from YYYY-MM-DD --to YYYY-MM-DD');
  }
  const from = new Date(`${values.from}T00:00:00.000Z`);
  const to = new Date(`${values.to}T23:59:59.999Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new Error('--from must be a valid date on or before --to');
  }
  return { from: from.toISOString(), to: to.toISOString() };
}

function print(report: PilotReport): void {
  const percent = (share: number | null): string => (share === null ? 'n/a' : `${Math.round(share * 100)}%`);
  console.log(`Pilot report ${report.range.from} .. ${report.range.to}\n`);
  console.log(`Accounts that logged in at least once: ${report.loggedInUsers}`);
  console.log('\nActive users per 7-day period:');
  for (const week of report.weeklyActive) console.log(`  ${week.start.slice(0, 10)} .. ${week.end.slice(0, 10)}  ${week.activeUsers}`);
  const { eligibleUsers, activeInSecondWeek, share } = report.retention;
  console.log(`\nActive in the last 7 of their first 14 days: ${activeInSecondWeek}/${eligibleUsers} (${percent(share)})`);
  console.log(`Distinct users with an "I'd subscribe" intent: ${report.intentUsers}`);
  console.log('\nTime from first login to first item added (minutes):');
  for (const row of report.timeToFirstValue) console.log(`  ${row.userId}  ${row.minutes ?? 'none yet'}`);
}

async function main(): Promise<void> {
  const range = readRange();
  const env = requireEnv(['DATABASE_URL'] as const);
  const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false });
  try {
    const events = await createPgRepositories(sql).events.listUntil(range.to);
    print(computePilotReport(events, range));
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
