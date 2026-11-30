import { describe, expect, it } from 'vitest';
import { normalizeName, todayInBucharest, urgencyOf } from '../../shared/domain.ts';

describe('urgencyOf (FR4.1)', () => {
  const today = '2026-03-10';

  it('classifies the boundaries of every urgency level', () => {
    expect(urgencyOf('2026-03-09', today)).toBe('expired');
    expect(urgencyOf('2026-03-10', today)).toBe('urgent');
    expect(urgencyOf('2026-03-12', today)).toBe('urgent');
    expect(urgencyOf('2026-03-13', today)).toBe('soon');
    expect(urgencyOf('2026-03-17', today)).toBe('soon');
    expect(urgencyOf('2026-03-18', today)).toBe('ok');
  });

  it('returns "none" for an item without a date, never an expiring level', () => {
    expect(urgencyOf(null, today)).toBe('none');
    expect(urgencyOf(undefined, today)).toBe('none');
  });

  it('rejects a malformed date instead of guessing', () => {
    expect(() => urgencyOf('10.03.2026', today)).toThrow(/Invalid ISO date/);
  });
});

describe('normalizeName (FR6.2)', () => {
  it('ignores case, Romanian diacritics and extra spaces', () => {
    expect(normalizeName('  Brânză   de VACĂ ')).toBe('branza de vaca');
    expect(normalizeName('Roșii')).toBe(normalizeName('rosii'));
    expect(normalizeName('Țelină')).toBe('telina');
  });
});

describe('todayInBucharest (R-08)', () => {
  it('is already the next day in Bucharest shortly before midnight UTC', () => {
    // 22:30 UTC on 9 March is 00:30 on 10 March in Bucharest (UTC+2 in winter).
    expect(todayInBucharest(new Date('2026-03-09T22:30:00Z'))).toBe('2026-03-10');
    // 21:30 UTC is still 23:30 on 9 March in Bucharest.
    expect(todayInBucharest(new Date('2026-03-09T21:30:00Z'))).toBe('2026-03-09');
  });

  it('follows summer time (UTC+3)', () => {
    expect(todayInBucharest(new Date('2026-07-09T21:30:00Z'))).toBe('2026-07-10');
  });
});
