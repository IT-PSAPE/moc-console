import { useMemo, useState } from "react";
import type { Stream } from "@moc/types/streams/stream";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { formatUtcIsoForDateTimeInput, validatedDateTimeInputToUtcIso } from "@moc/utils/zoned-date-time";
import type { DateTimeFieldsDraftValue } from "@moc/ui/components/form/date-time-fields";
import { combineDateTime } from "@moc/ui/hooks/use-date-time-fields";

type ScheduleEditOptions = { stream: Stream | null; save: (scheduledStartTime: string | null) => Promise<void> };
type ScheduleDraft = { streamId: string; parts: DateTimeFieldsDraftValue };

function splitDateTime(value: string): DateTimeFieldsDraftValue {
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

/** Inline edit of a stream's scheduled start: changes stay local until committed, so each save is one YouTube update. */
export function useStreamScheduleEdit({ stream, save }: ScheduleEditOptions) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saved = useMemo(() => formatUtcIsoForDateTimeInput(stream?.scheduledStartTime ?? null, timeZone), [stream?.scheduledStartTime, timeZone]);
  const activeDraft = draft && draft.streamId === stream?.id ? draft.parts : null;
  const parts = activeDraft ?? splitDateTime(saved);
  const value = combineDateTime(parts.date, parts.time);
  const isIncomplete = Boolean(parts.date || parts.time) && !(parts.date && parts.time);
  const isDirty = activeDraft !== null && (isIncomplete || value !== saved);
  const chosen = value ? validatedDateTimeInputToUtcIso(value, timeZone) : null;
  const validationError = value && !chosen ? "Choose a valid date and time in your browser timezone." : undefined;

  function change(next: DateTimeFieldsDraftValue): void {
    if (!stream || isSaving) return;
    setDraft({ streamId: stream.id, parts: next });
    setSaveError(null);
  }

  function cancel(): void {
    if (isSaving) return;
    setDraft(null);
    setSaveError(null);
  }

  async function commit(): Promise<void> {
    if (!isDirty || isIncomplete || validationError || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await save(chosen);
      setDraft(null);
    } catch (error) {
      setSaveError(getErrorMessage(error, "The scheduled start could not be saved."));
    } finally {
      setIsSaving(false);
    }
  }

  return { state: { parts, value, isDirty, isSaving, canCommit: isDirty && !isIncomplete && !validationError, error: saveError ?? validationError }, actions: { change, cancel, commit } };
}
