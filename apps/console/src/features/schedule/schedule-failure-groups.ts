export type ScheduleSourceFailure = {
  key: string;
  label: string;
  description: string;
  error: Error;
  isRetrying: boolean;
  retry: () => Promise<void>;
};

export type ScheduleFailureGroup = {
  key: string;
  title: string;
  description: string;
  isRetrying: boolean;
  retry: () => Promise<void>;
};

type FailureDetails = Error & { code?: unknown; status?: unknown };

function normalized(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function getFailureKey(error: Error): string {
  const details = error as FailureDetails;
  if (typeof details.status === "number" && (details.status === 401 || details.status === 403)) {
    return `auth:${details.status}:${typeof details.code === "string" ? details.code : "unknown"}`;
  }
  const status = typeof details.status === "number" ? details.status : "unknown";
  const code = typeof details.code === "string" ? details.code : "unknown";
  return `${normalized(error.name)}:${status}:${code}:${normalized(error.message)}`;
}

export function groupScheduleFailures(failures: readonly ScheduleSourceFailure[]): ScheduleFailureGroup[] {
  const grouped = new Map<string, ScheduleSourceFailure[]>();
  for (const failure of failures) {
    const key = getFailureKey(failure.error);
    const current = grouped.get(key) ?? [];
    current.push(failure);
    grouped.set(key, current);
  }

  return [...grouped.entries()].map(([key, entries]) => {
    const labels = [...new Set(entries.map(entry => entry.label))];
    const messages = [...new Set(entries.map(entry => entry.description))];
    const title = entries.length === 1 ? `Couldn't load ${labels[0]}` : "Some work data couldn't load";
    const description = entries.length === 1 ? messages[0] : `${labels.join(", ")}: ${messages.join("; ")}`;
    const isRetrying = entries.some(entry => entry.isRetrying);

    async function retry(): Promise<void> {
      await Promise.allSettled(entries.map(entry => entry.retry()));
    }

    return { key, title, description, isRetrying, retry };
  });
}
