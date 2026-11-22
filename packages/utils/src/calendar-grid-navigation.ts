/** Focus movement for a month grid. Weeks start on Monday, like the grid itself. */

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// Keeps the day of the month where it exists and falls back to the month's last day (31 Jan, PageDown, is 28 Feb).
function addMonths(date: Date, months: number): Date {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), lastDay));
}

/** The day that receives focus after `key` is pressed on `date`, or null when the key does not move focus. */
export function getCalendarGridTarget(date: Date, key: string): Date | null {
  const weekdayIndex = (date.getDay() + 6) % 7;
  switch (key) {
    case 'ArrowLeft': return addDays(date, -1);
    case 'ArrowRight': return addDays(date, 1);
    case 'ArrowUp': return addDays(date, -7);
    case 'ArrowDown': return addDays(date, 7);
    case 'Home': return addDays(date, -weekdayIndex);
    case 'End': return addDays(date, 6 - weekdayIndex);
    case 'PageUp': return addMonths(date, -1);
    case 'PageDown': return addMonths(date, 1);
    default: return null;
  }
}
