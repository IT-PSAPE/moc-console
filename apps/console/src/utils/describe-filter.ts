import { formatShortDate } from "@moc/utils/date-format";

const listedLimit = 2;

/** "Booked, Returned" for a short selection, "3 statuses" for a longer one. */
export function describeSelection<T extends string>(selected: ReadonlySet<T>, labels: Partial<Record<T, string>>, plural: string): string {
  if (selected.size === 0) return `No ${plural}`;
  if (selected.size > listedLimit) return `${selected.size} ${plural}`;
  return [...selected].map((value) => labels[value] ?? value).join(", ");
}

/** "Due 20 Nov – 24 Nov", "Due from 20 Nov" or "Due until 24 Nov"; null when neither end is set. */
export function describeDateRange({ start, end }: { start: string; end: string }, subject: string): string | null {
  const from = start && formatShortDate(start, { timeZone: "UTC" });
  const until = end && formatShortDate(end, { timeZone: "UTC" });
  if (from && until) return from === until ? `${subject} ${from}` : `${subject} ${from} – ${until}`;
  if (from) return `${subject} from ${from}`;
  if (until) return `${subject} until ${until}`;
  return null;
}
