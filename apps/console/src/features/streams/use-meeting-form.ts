import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { CreateMeetingParams } from "@/data/mutate-zoom";
import type { NotifyDestination } from "@moc/types/streams";
import type { ZoomMeeting, ZoomRecurrenceType } from "@moc/types/streams/zoom";
import { formatUtcIsoForDateTimeInput, validatedDateTimeInputToUtcIso } from "@moc/utils/zoned-date-time";
import { useTaskLifetime } from "@/hooks/use-task-lifetime";
import { useSaveFeedback } from "@/hooks/use-save-feedback";
import { useWorkspace } from "@/lib/workspace-context";
import { useAuth } from "@/lib/auth-context";
import { zoomCreateIssues } from "@/utils/provider-create-validation";
import { useProviderCreateDraft } from "./use-provider-create-draft";
import { useProviderCreateIssues } from "./use-provider-create-issues";
import { canonicalZoomRecurrence } from "@moc/utils/zoom-recurrence";
import { editableValueMatches } from "@/utils/editable-changes";
import { joinZoomWeekdays, parseZoomWeekdays, zoomWeekdayOfStart } from "./zoom-weekdays";

export const MEETING_TIMEZONES = [
  "UTC", "Africa/Harare", "Africa/Johannesburg", "America/New_York", "America/Chicago", "America/Denver",
  "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Tokyo", "Asia/Shanghai", "Australia/Sydney",
];

type MeetingDraft = {
  topic: string;
  description: string;
  startTime: string;
  duration: number;
  timezone: string;
  recurrenceType: ZoomRecurrenceType;
  recurrenceInterval: number | null;
  recurrenceDays: string;
  waitingRoom: boolean;
  muteOnEntry: boolean;
  continuousChat: boolean;
  notifyDestinations: NotifyDestination[];
};

function createDraft(meeting?: ZoomMeeting | null, initialTitle?: string, initialScheduledAt?: string): MeetingDraft {
  const timezone = meeting?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const startTime = initialScheduledAt ?? meeting?.startTime;
  return {
    topic: initialTitle ?? meeting?.topic ?? "",
    description: meeting?.description ?? "",
    startTime: startTime ? formatUtcIsoForDateTimeInput(startTime, timezone) : "",
    duration: meeting?.duration ?? 60,
    timezone,
    recurrenceType: meeting?.recurrenceType ?? "none",
    recurrenceInterval: meeting?.recurrenceInterval ?? null,
    recurrenceDays: meeting?.recurrenceDays ?? "",
    waitingRoom: meeting?.waitingRoom ?? true,
    muteOnEntry: meeting?.muteOnEntry ?? true,
    continuousChat: meeting?.continuousChat ?? false,
    notifyDestinations: [],
  };
}

type UseMeetingFormOptions = {
  initialTitle?: string;
  initialScheduledAt?: string;
  meeting?: ZoomMeeting | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (params: CreateMeetingParams) => Promise<void> | void;
};

export function useMeetingForm({ meeting, open, onOpenChange, onSubmit, initialTitle, initialScheduledAt }: UseMeetingFormOptions) {
  const { currentWorkspaceId } = useWorkspace();
  const { user } = useAuth();
  const scope = `${currentWorkspaceId}:${user?.id}:${open}:${meeting?.id}`;
  const [draft, setDraft] = useState(() => createDraft(meeting, initialTitle, initialScheduledAt));
  const baseline = useRef({ draft, meeting, open: false });
  const tasks = useTaskLifetime(scope);
  const pendingSubmit = useRef<AbortController | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [discardChangesOpen, setDiscardChangesOpen] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const isEditing = Boolean(meeting);
  const chosenStartTime = useMemo(() => draft.startTime ? validatedDateTimeInputToUtcIso(draft.startTime, draft.timezone) : null, [draft.startTime, draft.timezone]);
  const invalidStartTimeError = draft.startTime && !chosenStartTime ? "Choose a valid date and time in the meeting timezone." : undefined;
  const issues = useProviderCreateIssues();
  const startTimeError = invalidStartTimeError ?? issues.meta.messageFor("startTime") ?? (submitAttempted && !draft.startTime ? "Choose a start date and time." : undefined);
  const topicError = issues.meta.messageFor("topic") ?? (submitAttempted && !draft.topic.trim() ? "Enter a topic." : undefined);
  const weekdaysMissing = draft.recurrenceType === "weekly" && !draft.recurrenceDays;
  const recurrenceDaysError = submitAttempted && weekdaysMissing ? "Choose at least one day." : undefined;
  const canSubmit = !isSubmitting;
  const hasChanges = !editableValueMatches(draft, baseline.current.draft);
  const feedback = useSaveFeedback({ save: persistSubmit, discard: close, scope, errorTitle: isEditing ? "Couldn't update meeting" : "Couldn't schedule meeting", errorMessage: "The meeting could not be saved." });
  const creation = useProviderCreateDraft(`${currentWorkspaceId}:${user?.id}:zoom:${meeting?.id ?? "create"}`);

  useEffect(() => { pendingSubmit.current = null; setIsSubmitting(false); }, [scope]);

  useEffect(() => {
    const previous = baseline.current;
    const next = createDraft(meeting, initialTitle, initialScheduledAt);
    const reset = !open || !previous.open || previous.meeting?.id !== meeting?.id;
    baseline.current = { draft: next, meeting, open };
    if (reset) {
      pendingSubmit.current = null;
      setDraft(next);
      setDiscardChangesOpen(false);
      setIsSubmitting(false);
      setSubmitAttempted(false);
      return;
    }
    setDraft((current) => {
      const rebased = { ...next };
      for (const field of Object.keys(current) as (keyof MeetingDraft)[]) {
        if (!editableValueMatches(current[field], previous.draft[field])) Object.assign(rebased, { [field]: current[field] });
      }
      // A local wall time and its timezone, and recurrence's dependent values,
      // must move together rather than creating a schedule nobody selected.
      if (current.startTime !== previous.draft.startTime || current.timezone !== previous.draft.timezone) {
        rebased.startTime = current.startTime;
        rebased.timezone = current.timezone;
      }
      if (current.recurrenceType !== previous.draft.recurrenceType || current.recurrenceDays !== previous.draft.recurrenceDays) {
        rebased.recurrenceType = current.recurrenceType;
        rebased.recurrenceInterval = current.recurrenceInterval;
        rebased.recurrenceDays = current.recurrenceDays;
      }
      return rebased;
    });
  }, [initialTitle, initialScheduledAt, meeting, open]);

  useEffect(() => () => { pendingSubmit.current = null; }, []);

  function update<K extends keyof MeetingDraft>(field: K, value: MeetingDraft[K]) {
    if (pendingSubmit.current || (meeting?.providerDetailsVerified === false && field !== "topic" && field !== "description")) return;
    setDraft((current) => ({ ...current, [field]: value }));
    if (field === "topic" || field === "description" || field === "startTime") issues.actions.clear(field);
  }

  function close() {
    pendingSubmit.current?.abort();
    pendingSubmit.current = null;
    setDraft(baseline.current.draft);
    setIsSubmitting(false);
    setDiscardChangesOpen(false);
    setSubmitAttempted(false);
    issues.actions.reset();
    onOpenChange(false);
  }

  function requestClose() {
    if (hasChanges) {
      setDiscardChangesOpen(true);
      return;
    }
    close();
  }

  function cancelDiscardChanges() {
    setDiscardChangesOpen(false);
  }

  function changeTopic(event: ChangeEvent<HTMLInputElement>) { update("topic", event.target.value); }
  function changeDescription(event: ChangeEvent<HTMLTextAreaElement>) { update("description", event.target.value); }
  function changeDuration(event: ChangeEvent<HTMLInputElement>) { update("duration", Math.max(1, parseInt(event.target.value) || 60)); }
  function changeRecurrenceDays(event: ChangeEvent<HTMLInputElement>) { update("recurrenceDays", event.target.value); }
  function changeRecurrenceWeekdays(values: string[]) { update("recurrenceDays", joinZoomWeekdays(values)); }
  function changeWaitingRoom(event: ChangeEvent<HTMLInputElement>) { update("waitingRoom", event.target.checked); }
  function changeMuteOnEntry(event: ChangeEvent<HTMLInputElement>) { update("muteOnEntry", event.target.checked); }
  function changeContinuousChat(event: ChangeEvent<HTMLInputElement>) { update("continuousChat", event.target.checked); }
  function changeTimezone(value: string | null) { if (value !== null) update("timezone", value); }
  function changeRecurrenceType(value: string) {
    if (pendingSubmit.current || meeting?.providerDetailsVerified === false) return;
    setDraft((current) => ({ ...current, recurrenceType: value as ZoomRecurrenceType, recurrenceInterval: value === "none" ? null : current.recurrenceInterval ?? 1, recurrenceDays: current.recurrenceType === value ? current.recurrenceDays : value === "weekly" ? zoomWeekdayOfStart(current.startTime) : "" }));
  }

  async function persistSubmit(chosenStartTime: string): Promise<void> {
    try { await submitDraft(chosenStartTime); } catch (error) { if (!issues.actions.reject(error)) throw error; }
  }

  async function submitDraft(chosenStartTime: string): Promise<void> {
    const startTime = draft.startTime === baseline.current.draft.startTime && draft.timezone === baseline.current.draft.timezone && baseline.current.meeting?.startTime
      ? baseline.current.meeting.startTime : chosenStartTime;
    const previous = baseline.current.draft;
    const preservesRecurrence = isEditing && draft.recurrenceType === previous.recurrenceType && draft.recurrenceInterval === previous.recurrenceInterval && draft.recurrenceDays === previous.recurrenceDays;
    const recurrence = preservesRecurrence
      ? { recurrenceType: draft.recurrenceType, recurrenceInterval: draft.recurrenceInterval, recurrenceDays: draft.recurrenceDays || null }
      : canonicalZoomRecurrence(draft.recurrenceType, draft.recurrenceInterval, draft.recurrenceDays || null, startTime, draft.timezone);
    await onSubmit({
      topic: draft.topic.trim(), description: draft.description.trim(), startTime, duration: draft.duration, timezone: draft.timezone,
      recurrenceType: recurrence.recurrenceType, recurrenceInterval: recurrence.recurrenceInterval, recurrenceDays: recurrence.recurrenceDays,
      waitingRoom: draft.waitingRoom, muteOnEntry: draft.muteOnEntry, continuousChat: draft.continuousChat,
      signal: pendingSubmit.current?.signal, notifyDestinations: draft.notifyDestinations, createAttempt: isEditing ? undefined : creation.attempt.current, originalMeeting: baseline.current.meeting ?? undefined,
    });
  }

  async function submit() {
    if (pendingSubmit.current) return;
    const found = isEditing ? [] : zoomCreateIssues({ topic: draft.topic, description: draft.description, startTime: chosenStartTime }, Date.now());
    if (!isEditing) issues.actions.set(found);
    if (found.length || !draft.topic.trim() || !chosenStartTime || weekdaysMissing) {
      setSubmitAttempted(true);
      return;
    }
    if (!canSubmit) return;
    const submission = tasks.start();
    if (submission.signal.aborted) return;
    pendingSubmit.current = submission;
    setIsSubmitting(true);
    try {
      const saved = await feedback.actions.save(chosenStartTime);
      if (issues.actions.takeRejection()) return;
      if (saved && pendingSubmit.current === submission) {
        if (!isEditing) await creation.actions.complete();
        if (pendingSubmit.current === submission) feedback.actions.discard();
      }
    } finally {
      tasks.finish(submission);
      if (pendingSubmit.current === submission) {
        pendingSubmit.current = null;
        setIsSubmitting(false);
      }
    }
  }

  return {
    state: { ...draft, recurrenceWeekdays: parseZoomWeekdays(draft.recurrenceDays), startTimeError, topicError, descriptionError: issues.meta.messageFor("description"), recurrenceDaysError, canSubmit, isSubmitting, discardChangesOpen, saveError: feedback.state.error },
    actions: { cancelDiscardChanges, changeContinuousChat, changeDescription, changeDuration, changeMuteOnEntry, changeRecurrenceDays, changeRecurrenceType, changeRecurrenceWeekdays, changeTimezone, changeTopic, changeWaitingRoom, close: feedback.actions.discard, requestClose, setNotifyDestinations: (value: NotifyDestination[]) => update("notifyDestinations", value), setStartTime: (value: string) => update("startTime", value), submit },
    meta: { isEditing, isDirty: hasChanges, requiresProviderRefresh: meeting?.providerDetailsVerified === false, title: isEditing ? "Edit meeting" : "Schedule meeting", submitLabel: isSubmitting ? (isEditing ? "Updating…" : "Scheduling…") : (isEditing ? "Update meeting" : "Schedule meeting") },
  };
}
