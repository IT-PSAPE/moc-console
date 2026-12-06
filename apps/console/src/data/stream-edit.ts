import type { Stream } from "@moc/types/streams/stream"
import { assertEditableChanges, getEditableChanges } from "@/utils/editable-changes"
import { youtubeApiFetch } from "@/lib/youtube-client"
import { providerRequestError } from "@/lib/provider-request-error"

export const STREAM_EDIT_FIELDS = ["title", "description", "privacyStatus", "isForKids", "scheduledStartTime", "categoryId", "tags", "latencyPreference", "enableDvr", "enableEmbed", "enableAutoStart", "enableAutoStop", "playlistId"] as const satisfies readonly (keyof Stream)[]
export type StreamEdit = Pick<Stream, typeof STREAM_EDIT_FIELDS[number]>

type Broadcast = {
  etag?: string
  snippet?: Record<string, unknown>
  status?: Record<string, unknown>
  contentDetails?: Record<string, unknown>
}

const BROADCAST_FIELDS = {
  title: ["snippet", "title"], description: ["snippet", "description"], scheduledStartTime: ["snippet", "scheduledStartTime"],
  privacyStatus: ["status", "privacyStatus"], isForKids: ["status", "selfDeclaredMadeForKids"],
  latencyPreference: ["contentDetails", "latencyPreference"], enableDvr: ["contentDetails", "enableDvr"],
  enableEmbed: ["contentDetails", "enableEmbed"], enableAutoStart: ["contentDetails", "enableAutoStart"], enableAutoStop: ["contentDetails", "enableAutoStop"],
} as const

function pick(source: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(fields.filter((field) => field in source).map((field) => [field, source[field]]))
}

export function getStreamEdit(original: Stream, values: Partial<StreamEdit>): Partial<StreamEdit> {
  const submitted = { ...values }
  if (submitted.scheduledStartTime && original.scheduledStartTime && Date.parse(submitted.scheduledStartTime) === Date.parse(original.scheduledStartTime)) {
    submitted.scheduledStartTime = original.scheduledStartTime
  }
  return getEditableChanges(original, submitted, STREAM_EDIT_FIELDS)
}

/** YouTube replaces entire requested parts; retain fresh, writable siblings. */
export async function updateBroadcastFields(original: Stream, changes: Partial<StreamEdit>, generation?: string): Promise<Partial<StreamEdit>> {
  const fields = Object.keys(BROADCAST_FIELDS) as (keyof typeof BROADCAST_FIELDS)[]
  const changed = fields.filter((field) => field in changes)
  if (!changed.length) return {}
  const existingResponse = await youtubeApiFetch(`/liveBroadcasts?part=snippet,status,contentDetails&id=${encodeURIComponent(original.youtubeBroadcastId)}`, { workspaceId: original.workspaceId, generation })
  if (!existingResponse.ok) throw await providerRequestError(existingResponse, "Failed to load broadcast before update")
  const data = await existingResponse.json() as { items?: Broadcast[] }
  const existing = data.items?.[0]
  if (!existing?.etag || !existing.contentDetails?.boundStreamId) throw new Error("The broadcast's current version and ingestion binding could not be confirmed. Refresh streams before updating.")

  const latest = { ...original }
  const parts = new Map<string, Record<string, unknown>>()
  for (const field of changed) {
    const [part, property] = BROADCAST_FIELDS[field]
    const source = existing[part]
    if (!source) throw new Error("The broadcast's current settings could not be loaded safely")
    const current = source[property] ?? (field === "description" ? "" : field === "isForKids" ? existing.status?.madeForKids ?? false : original[field])
    Object.assign(latest, { [field]: current })
    if (!parts.has(part)) {
      const writable = part === "snippet"
        ? pick(source, ["title", "description", "categoryId", "scheduledStartTime", "scheduledEndTime"])
        : part === "status"
          ? pick(source, ["privacyStatus", "selfDeclaredMadeForKids"])
          : pick(source, ["enableAutoStart", "enableAutoStop", "enableClosedCaptions", "closedCaptionsType", "enableDvr", "enableEmbed", "recordFromStart", "availabilityConfig", "projection", "latencyPreference"])
      if (part === "contentDetails") {
        const monitor = source.monitorStream as Record<string, unknown> | undefined
        if (!monitor || typeof monitor.enableMonitorStream !== "boolean" || typeof monitor.broadcastStreamDelayMs !== "number") {
          throw new Error("The broadcast's monitor settings could not be confirmed. Refresh streams before updating.")
        }
        writable.monitorStream = pick(monitor, ["enableMonitorStream", "broadcastStreamDelayMs"])
      }
      if (part === "snippet" && (typeof writable.title !== "string" || typeof writable.scheduledStartTime !== "string")) throw new Error("The broadcast's current schedule could not be loaded safely")
      parts.set(part, writable)
    }
    const value = changes[field]
    if (field === "scheduledStartTime" && !value) throw new Error("Choose a scheduled start time before saving this change")
    const target = parts.get(part)
    if (target) target[property] = value
  }
  if (latest.scheduledStartTime && original.scheduledStartTime && Date.parse(latest.scheduledStartTime) === Date.parse(original.scheduledStartTime)) latest.scheduledStartTime = original.scheduledStartTime
  assertEditableChanges<Stream>(original, changes, latest)
  const response = await youtubeApiFetch(`/liveBroadcasts?part=${[...parts.keys()].join(",")}`, {
    workspaceId: original.workspaceId, generation,
    method: "PUT",
    headers: { "If-Match": existing.etag },
    body: JSON.stringify({ id: original.youtubeBroadcastId, ...Object.fromEntries(parts) }),
  })
  if (!response.ok) throw await providerRequestError(response, "Failed to update broadcast")
  let accepted = await response.json() as Broadcast
  if (changed.some((field) => { const [part, property] = BROADCAST_FIELDS[field]; return accepted[part]?.[property] === undefined })) {
    const readback = await youtubeApiFetch(`/liveBroadcasts?part=snippet,status,contentDetails&id=${encodeURIComponent(original.youtubeBroadcastId)}`, { workspaceId: original.workspaceId, generation })
    if (!readback.ok) throw await providerRequestError(readback, "The broadcast was updated, but its accepted settings could not be confirmed. Refresh streams before retrying.")
    const canonical = await readback.json() as { items?: Broadcast[] }
    if (!canonical.items?.[0]) throw new Error("The updated broadcast could not be confirmed")
    accepted = canonical.items[0]
  }
  const actual: Partial<StreamEdit> = {}
  for (const field of changed) {
    const [part, property] = BROADCAST_FIELDS[field]
    const current = accepted[part]?.[property]
    if (current === undefined) throw new Error("The broadcast's accepted settings could not be confirmed")
    Object.assign(actual, { [field]: current })
  }
  return actual
}
