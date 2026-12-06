import { getChecklistCounts } from "@/features/checklists/checklist-helpers"
import { moc } from "@/lib/moc-client"
import { routes } from "@/screens/console-routes"
import { MocApiError } from "@moc/sdk/error"
import { invalidateWorkspaceResource } from "./workspace-resource-cache"
import { refreshChangedItemActivity } from './item-discussion-cache'
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } from './workspace-cache-scope'
import { publishWorkspaceEntity, removeWorkspaceEntity } from './workspace-entity-cache'
import { queueWorkspaceMutation } from './workspace-mutation-queue'

export type RequestLinkedKind = "checklist" | "booking" | "venue-booking" | "stream" | "meeting"
export type RequestLinkedRecord = {
  id: string
  key: string
  kind: RequestLinkedKind
  label: string
  detail: string
  href: string
  requestId: string | null
}
export type RequestLinkOption = { id: string; label: string }

export function requestLinkResource(kind: RequestLinkedKind, id: string): string {
  return `${kind}:${id}:request-link`
}

export async function fetchRequestLinkOptions(workspaceId: string): Promise<RequestLinkOption[]> {
  const [requests, archived] = await Promise.all([moc.requests.list(workspaceId), moc.requests.listArchived(workspaceId)])
  return [...requests, ...archived].map((request) => ({ id: request.id, label: `${request.title} · ${request.id.slice(0, 8)}` }))
}

export async function fetchRequestLinkedRecords(workspaceId: string): Promise<RequestLinkedRecord[]> {
  const [bookings, venues, streams, meetings, checklists] = await Promise.all([
    moc.bookings.list(workspaceId), moc.venueBookings.list(workspaceId),
    moc.streams.listStreams(workspaceId), moc.streams.listZoomMeetings(workspaceId), moc.checklists.list(workspaceId),
  ])
  return [
    ...checklists.filter((record) => record.kind === "instance").map((record) => {
      const counts = getChecklistCounts(record)
      const detail = counts.total ? `Checklist · ${counts.checked} of ${counts.total} complete` : "Checklist · No items"
      return { id: record.id, key: `checklist:${record.id}`, kind: "checklist" as const, label: record.name, detail, href: `/${routes.checklists}/${record.id}`, requestId: record.requestId ?? null }
    }),
    ...bookings.map((record) => ({ id: record.id, key: `booking:${record.id}`, kind: "booking" as const, label: record.title, detail: `Equipment · ${record.trackingCode}`, href: `/${routes.bookings}/${record.id}`, requestId: record.requestId ?? null })),
    ...venues.map((record) => ({ id: record.id, key: `venue-booking:${record.id}`, kind: "venue-booking" as const, label: record.title, detail: `Venue · ${record.venueName} · ${record.trackingCode}`, href: `/${routes.venues}/${record.id}`, requestId: record.requestId ?? null })),
    ...streams.map((record) => ({ id: record.id, key: `stream:${record.id}`, kind: "stream" as const, label: record.title, detail: "YouTube stream", href: `/${routes.streams}/stream/${record.id}`, requestId: record.requestId ?? null })),
    ...meetings.map((record) => ({ id: record.id, key: `meeting:${record.id}`, kind: "meeting" as const, label: record.topic, detail: `Zoom · ${record.zoomMeetingId}`, href: `/${routes.streams}/meeting/${record.id}`, requestId: record.requestId ?? null })),
  ]
}

export function shouldRefreshRequestLink(error: unknown): error is MocApiError {
  return error instanceof MocApiError && (error.status === 404 || error.status === 409)
}

export async function setRecordRequest(kind: RequestLinkedKind, id: string, requestId: string | null, expectedRequestId: string | null, workspaceId: string): Promise<void> {
  const scope = captureWorkspaceCacheScope(workspaceId)
  return queueWorkspaceMutation(scope, `request-link:${kind}:${id}`, async () => {
    const resource = { checklist: "checklists", booking: "bookings", "venue-booking": "venue-bookings", stream: "streams", meeting: "zoom-meetings" }[kind]
    let failure: MocApiError | undefined
    try {
      switch (kind) {
        case "checklist": await moc.checklists.setRequest(id, requestId, expectedRequestId, workspaceId); break
        case "booking": await moc.bookings.setRequest(id, requestId, expectedRequestId, workspaceId); break
        case "venue-booking": await moc.venueBookings.setRequest(id, requestId, expectedRequestId, workspaceId); break
        case "stream": await moc.streams.setStreamRequest(id, requestId, expectedRequestId, workspaceId); break
        case "meeting": await moc.streams.setMeetingRequest(id, requestId, expectedRequestId, workspaceId); break
      }
    } catch (error) {
      if (!shouldRefreshRequestLink(error)) throw error
      failure = error
    }
    if (isCurrentWorkspaceCacheScope(scope)) {
      let confirmed: LinkedRecord | null | undefined
      try { confirmed = await fetchLinkedRecord(kind, id, workspaceId) }
      catch { if (isCurrentWorkspaceCacheScope(scope)) invalidateWorkspaceResource(workspaceId, resource) }
      if (isCurrentWorkspaceCacheScope(scope)) {
        const canonical = confirmed ? publishWorkspaceEntity(scope, resource, confirmed) : confirmed
        if (confirmed === null) removeWorkspaceEntity(scope, resource, id)
        const latestRequestId = canonical === undefined ? (failure ? undefined : requestId) : canonical?.requestId ?? null
        refreshChangedItemActivity(workspaceId, requestLinkResource(kind, id), { requestId: expectedRequestId }, { requestId: latestRequestId })
        invalidateWorkspaceResource(workspaceId, "request-linked-records")
        invalidateWorkspaceResource(workspaceId, requestLinkResource(kind, id))
      }
    }
    if (failure) throw failure
  })
}

type LinkedRecord = { id: string; requestId?: string | null; updatedAt?: string }

async function fetchLinkedRecord(kind: RequestLinkedKind, id: string, workspaceId: string): Promise<LinkedRecord | null> {
  let record: LinkedRecord | null | undefined
  switch (kind) {
    case "checklist": record = await moc.checklists.getById(id, workspaceId); break
    case "booking": record = await moc.bookings.getById(id, workspaceId); break
    case "venue-booking": record = await moc.venueBookings.getById(id, workspaceId); break
    case "stream": record = await moc.streams.getStream(id, workspaceId); break
    case "meeting": record = await moc.streams.getZoomMeeting(id, workspaceId); break
  }
  return record ?? null
}

export async function fetchRecordRequest(kind: RequestLinkedKind, id: string, workspaceId: string): Promise<string | null> {
  const record = await fetchLinkedRecord(kind, id, workspaceId)
  if (!record) throw new Error("Record not found")
  return record.requestId ?? null
}
