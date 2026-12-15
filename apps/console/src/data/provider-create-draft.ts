import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"
import type { CreateStreamParams } from "./create-stream-types"
import type { CreateMeetingParams } from "./mutate-zoom"

export type YouTubeCreateDraftParams = Omit<CreateStreamParams, "thumbnail" | "createAttempt" | "notifyDestinations">
export type ZoomCreateDraftParams = Omit<CreateMeetingParams, "createAttempt" | "signal" | "originalMeeting" | "notifyDestinations">
type Draft = Record<string, unknown>

// A creation counts as running only while it keeps reporting back.
const IN_PROGRESS_WINDOW_MS = 2 * 60_000
const RUNNING_STAGES: ReadonlyArray<ProviderCreateAttempt["stage"]> = ["ready", "creating", "remote", "persisting"]
const PRIVACY_VALUES = ["public", "private", "unlisted"]
const LATENCY_VALUES = ["normal", "low", "ultraLow"]
const RECURRENCE_VALUES = ["none", "daily", "weekly", "monthly"]

function isText(value: unknown): value is string { return typeof value === "string" }
function isFlag(value: unknown): value is boolean { return typeof value === "boolean" }
function isTextOrNull(value: unknown): value is string | null { return value === null || isText(value) }
function isOneOf(value: unknown, allowed: string[]): value is string { return isText(value) && allowed.includes(value) }
function isOptionalText(value: unknown): value is string | undefined { return value === undefined || isText(value) }

/** Only the form values a retry needs; callers pass extra fields that must never be saved. */
export function youtubeCreateDraft(params: CreateStreamParams): Draft {
  return {
    requestId: params.requestId, title: params.title, description: params.description, privacyStatus: params.privacyStatus, isForKids: params.isForKids,
    scheduledStartTime: params.scheduledStartTime ?? null, categoryId: params.categoryId ?? null, tags: params.tags, latencyPreference: params.latencyPreference,
    enableDvr: params.enableDvr, enableEmbed: params.enableEmbed, enableAutoStart: params.enableAutoStart, enableAutoStop: params.enableAutoStop, playlistId: params.playlistId ?? null,
  }
}

export function youtubeCreateParamsFromDraft(draft: Draft | null): YouTubeCreateDraftParams | null {
  if (!draft) return null
  const { requestId, title, description, privacyStatus, isForKids, scheduledStartTime, categoryId, tags, latencyPreference, enableDvr, enableEmbed, enableAutoStart, enableAutoStop, playlistId } = draft
  if (!isOptionalText(requestId) || !isText(title) || !isText(description) || !isOneOf(privacyStatus, PRIVACY_VALUES) || !isFlag(isForKids)) return null
  if (!isTextOrNull(scheduledStartTime) || !isTextOrNull(categoryId) || !Array.isArray(tags) || !tags.every(isText) || !isOneOf(latencyPreference, LATENCY_VALUES)) return null
  if (!isFlag(enableDvr) || !isFlag(enableEmbed) || !isFlag(enableAutoStart) || !isFlag(enableAutoStop) || !isTextOrNull(playlistId)) return null
  return { requestId, title, description, privacyStatus: privacyStatus as YouTubeCreateDraftParams["privacyStatus"], isForKids, scheduledStartTime, categoryId, tags, latencyPreference: latencyPreference as YouTubeCreateDraftParams["latencyPreference"], enableDvr, enableEmbed, enableAutoStart, enableAutoStop, playlistId }
}

export function zoomCreateDraft(params: CreateMeetingParams): Draft {
  return {
    requestId: params.requestId, topic: params.topic, description: params.description, startTime: params.startTime, duration: params.duration, timezone: params.timezone,
    recurrenceType: params.recurrenceType, recurrenceInterval: params.recurrenceInterval ?? null, recurrenceDays: params.recurrenceDays ?? null,
    waitingRoom: params.waitingRoom, muteOnEntry: params.muteOnEntry, continuousChat: params.continuousChat,
  }
}

export function zoomCreateParamsFromDraft(draft: Draft | null): ZoomCreateDraftParams | null {
  if (!draft) return null
  const { requestId, topic, description, startTime, duration, timezone, recurrenceType, recurrenceInterval, recurrenceDays, waitingRoom, muteOnEntry, continuousChat } = draft
  if (!isOptionalText(requestId) || !isText(topic) || !isText(description) || !isText(startTime) || typeof duration !== "number" || !Number.isFinite(duration) || !isText(timezone)) return null
  if (!isOneOf(recurrenceType, RECURRENCE_VALUES) || !(recurrenceInterval === null || (typeof recurrenceInterval === "number" && Number.isFinite(recurrenceInterval))) || !isTextOrNull(recurrenceDays)) return null
  if (!isFlag(waitingRoom) || !isFlag(muteOnEntry) || !isFlag(continuousChat)) return null
  return { requestId, topic, description, startTime, duration, timezone, recurrenceType: recurrenceType as ZoomCreateDraftParams["recurrenceType"], recurrenceInterval, recurrenceDays, waitingRoom, muteOnEntry, continuousChat }
}

function canRetryDraft(attempt: ProviderCreateAttempt): boolean {
  if (attempt.provider === "youtube") return youtubeCreateParamsFromDraft(attempt.draft) !== null
  if (attempt.provider === "zoom") return zoomCreateParamsFromDraft(attempt.draft) !== null
  return false
}

/** What a saved creation shows in a list: its name, when it starts, and whether Retry can rebuild it. */
export function pendingCreationDetails(attempt: ProviderCreateAttempt): { title: string; startsAt: string | null; canRetry: boolean } {
  const draft = attempt.draft ?? {}
  const name = isText(draft.title) ? draft.title : isText(draft.topic) ? draft.topic : ""
  const start = isText(draft.scheduledStartTime) ? draft.scheduledStartTime : isText(draft.startTime) ? draft.startTime : null
  return { title: name.trim() || "Untitled", startsAt: start, canRetry: canRetryDraft(attempt) }
}

/** True while another request is plausibly still running, not stalled or failed. */
export function isCreationInProgress(attempt: ProviderCreateAttempt, now = Date.now()): boolean {
  if (!RUNNING_STAGES.includes(attempt.stage) || attempt.message != null) return false
  const changedAt = Date.parse(attempt.updatedAt ?? "")
  return !Number.isNaN(changedAt) && now - changedAt <= IN_PROGRESS_WINDOW_MS
}
