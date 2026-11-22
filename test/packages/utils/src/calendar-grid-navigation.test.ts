import { describe, expect, it } from 'vitest';
import { getCalendarGridTarget } from '../../../../packages/utils/src/calendar-grid-navigation';

function localDate(year: number, month: number, day: number): Date {
  return new Date(year, month, day);
}

function target(from: Date, key: string): string | null {
  const result = getCalendarGridTarget(from, key);
  return result ? `${result.getFullYear()}-${result.getMonth() + 1}-${result.getDate()}` : null;
}

describe('calendar grid navigation', () => {
  // 2026-11-18 is a Wednesday.
  const wednesday = localDate(2026, 10, 18);

  it('moves a day with the left and right arrows and a week with up and down', () => {
    expect(target(wednesday, 'ArrowLeft')).toBe('2026-11-17');
    expect(target(wednesday, 'ArrowRight')).toBe('2026-11-19');
    expect(target(wednesday, 'ArrowUp')).toBe('2026-11-11');
    expect(target(wednesday, 'ArrowDown')).toBe('2026-11-25');
  });

  it('crosses month and year boundaries by calendar day', () => {
    expect(target(localDate(2026, 10, 30), 'ArrowRight')).toBe('2026-12-1');
    expect(target(localDate(2026, 11, 31), 'ArrowRight')).toBe('2027-1-1');
    expect(target(localDate(2026, 0, 3), 'ArrowUp')).toBe('2025-12-27');
  });

  it('jumps to the Monday and Sunday of the week', () => {
    expect(target(wednesday, 'Home')).toBe('2026-11-16');
    expect(target(wednesday, 'End')).toBe('2026-11-22');
    expect(target(localDate(2026, 10, 16), 'Home')).toBe('2026-11-16');
    expect(target(localDate(2026, 10, 22), 'End')).toBe('2026-11-22');
    expect(target(localDate(2026, 10, 22), 'Home')).toBe('2026-11-16');
  });

  it('moves a month with Page Up and Page Down and clamps to the last day', () => {
    expect(target(wednesday, 'PageDown')).toBe('2026-12-18');
    expect(target(wednesday, 'PageUp')).toBe('2026-10-18');
    expect(target(localDate(2026, 0, 31), 'PageDown')).toBe('2026-2-28');
    expect(target(localDate(2024, 0, 31), 'PageDown')).toBe('2024-2-29');
    expect(target(localDate(2026, 2, 31), 'PageUp')).toBe('2026-2-28');
    expect(target(localDate(2026, 0, 15), 'PageUp')).toBe('2025-12-15');
  });

  it('ignores keys that do not move focus', () => {
    expect(getCalendarGridTarget(wednesday, 'Enter')).toBeNull();
    expect(getCalendarGridTarget(wednesday, ' ')).toBeNull();
    expect(getCalendarGridTarget(wednesday, 'a')).toBeNull();
  });
});
