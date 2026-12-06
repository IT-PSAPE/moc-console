import { afterEach, describe, expect, it } from 'vitest';
import { isWithinCalendarDateRange } from '../../../../packages/utils/src/calendar-date-range';

const originalTimeZone = process.env.TZ;

afterEach(() => {
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
});

describe.each(['UTC', 'Africa/Johannesburg', 'America/New_York'])('calendar date filters in %s', (timeZone) => {
  it('includes both selected days, with the next local midnight excluded', () => {
    process.env.TZ = timeZone;
    const range = { start: '2026-11-18', end: '2026-11-19' };
    const samples = [
      [new Date(2026, 10, 17, 23, 59, 59, 999), false],
      [new Date(2026, 10, 18), true],
      [new Date(2026, 10, 19, 23, 59, 59, 999), true],
      [new Date(2026, 10, 20), false],
    ] as const;
    for (const [date, expected] of samples) {
      expect(isWithinCalendarDateRange(date.toISOString(), range)).toBe(expected);
    }
  });

  it('supports an inclusive start or end without the other bound', () => {
    process.env.TZ = timeZone;
    const early = new Date(2026, 10, 18, 0, 1).toISOString();
    const late = new Date(2026, 10, 18, 23, 59).toISOString();
    expect(isWithinCalendarDateRange(early, { start: '2026-11-18', end: '' })).toBe(true);
    expect(isWithinCalendarDateRange(late, { start: '', end: '2026-11-18' })).toBe(true);
    expect(isWithinCalendarDateRange(early, { start: '', end: '2026-11-17' })).toBe(false);
    expect(isWithinCalendarDateRange(late, { start: '2026-11-19', end: '' })).toBe(false);
  });
});

it.each(['2026-03-08', '2026-11-01'])('includes the whole DST transition day %s', (day) => {
  process.env.TZ = 'America/New_York';
  const range = { start: day, end: day };
  const localStart = new Date(`${day}T00:00:00`);
  const nextDay = new Date(localStart);
  nextDay.setDate(nextDay.getDate() + 1);
  expect((nextDay.getTime() - localStart.getTime()) / 3_600_000).toBe(day.includes('03') ? 23 : 25);
  expect(isWithinCalendarDateRange(localStart.toISOString(), range)).toBe(true);
  expect(isWithinCalendarDateRange(new Date(nextDay.getTime() - 1).toISOString(), range)).toBe(true);
  expect(isWithinCalendarDateRange(nextDay.toISOString(), range)).toBe(false);
});

it('ends at the next midnight when a DST day starts at 01:00', () => {
  process.env.TZ = 'America/Sao_Paulo';
  const range = { start: '2018-11-04', end: '2018-11-04' };
  const start = new Date(2018, 10, 4);
  expect(start.getHours()).toBe(1);
  expect(isWithinCalendarDateRange(start.toISOString(), range)).toBe(true);
  expect(isWithinCalendarDateRange(new Date(2018, 10, 4, 23, 59, 59, 999).toISOString(), range)).toBe(true);
  expect(isWithinCalendarDateRange(new Date(2018, 10, 5).toISOString(), range)).toBe(false);
});

it('retains undated rows without a date filter and omits invalid timestamps when filtering', () => {
  for (const timestamp of [null, undefined, '', 'not-a-timestamp']) {
    expect(isWithinCalendarDateRange(timestamp, { start: '', end: '' })).toBe(true);
    expect(isWithinCalendarDateRange(timestamp, { start: '2026-11-18', end: '' })).toBe(false);
    expect(isWithinCalendarDateRange(timestamp, { start: '', end: '2026-11-18' })).toBe(false);
  }
});

it('does not broaden malformed, nonexistent, or reversed filter dates', () => {
  const timestamp = '2026-11-18T12:00:00Z';
  for (const invalid of ['2026-1-18', '2026-02-30', 'not-a-date', '2026-11-18T00:00:00Z']) {
    expect(isWithinCalendarDateRange(timestamp, { start: invalid, end: '' })).toBe(false);
    expect(isWithinCalendarDateRange(timestamp, { start: '', end: invalid })).toBe(false);
  }
  expect(isWithinCalendarDateRange(timestamp, { start: '2026-11-19', end: '2026-11-18' })).toBe(false);
});
