import { assertIntegrationGeneration, captureIntegrationGeneration } from "@moc/backend/integrations/connection-generation"
import { announceMeetingCreated } from "../notifications/created-announcement.js"
import { queryRows, withActor } from "@moc/backend/database"
import { proxyZoomApiRequest } from "../zoom-api.js"
import type { ZoomRecurrenceRule } from "@moc/types/streams/zoom"
import type { ZoomMeetingReconciliationRow } from "./meeting-reconciliation.js"
import type { ZoomMeetingSyncRow, ZoomMeetingUpsertRow } from "./meeting-row.js"

export type TrackedMeetingRow = ZoomMeetingReconciliationRow & { created_by: string; updated_at?: string; recurrence_rule?: ZoomRecurrenceRule | null; provider_details_verified?: boolean }

export type AdoptedMeetingRow = {
  id: string
  join_url: string | null
  notified_at: string | null
  start_time: string | null
  topic: string
  zoom_meeting_id: number
}

type AdoptedMeetingSqlRow = Omit<AdoptedMeetingRow, "zoom_meeting_id"> & { zoom_meeting_id: string | number }
type TrackedMeetingSqlRow = Omit<TrackedMeetingRow, "zoom_meeting_id"> & { zoom_meeting_id: string | number }

function parseZoomMeetingId(value: string | number): number {
  const zoomMeetingId = Number(value)
  if (!Number.isSafeInteger(zoomMeetingId)) throw new Error("Zoom meeting id is outside the supported integer range")
  return zoomMeetingId
}

export type ZoomSyncDependencies = {
  announceMeeting: (workspaceId: string, row: AdoptedMeetingRow) => Promise<void>
  deleteMeetings: (workspaceId: string, meetingRowIds: string[], generation?: string) => Promise<void>
  fetchUpcomingMeetings: (workspaceId: string, generation?: string) => Promise<ZoomMeetingSyncRow[]>
  lookUpMeeting: (workspaceId: string, zoomMeetingId: number, generation?: string) => Promise<ZoomMeetingSyncRow>
  now: () => Date
  readAdoptedMeetings: (workspaceId: string, zoomMeetingIds: number[], generation?: string) => Promise<AdoptedMeetingRow[]>
  readTrackedMeetings: (workspaceId: string) => Promise<TrackedMeetingRow[]>
  upsertMeetings: (rows: ZoomMeetingUpsertRow[]) => Promise<void>
}

async function fetchUpcomingMeetings(workspaceId: string, generation?: string): Promise<ZoomMeetingSyncRow[]> {
  const meetings: ZoomMeetingSyncRow[] = []
  let pageToken: string | undefined
  do {
    const pageParam = pageToken ? `&next_page_token=${encodeURIComponent(pageToken)}` : ""
    const response = await proxyZoomApiRequest({
      method: "GET",
      path: `/users/me/meetings?type=upcoming&page_size=300${pageParam}`,
      workspaceId, generation,
    })
    const data = await response.json() as { meetings?: ZoomMeetingSyncRow[]; next_page_token?: string }
    meetings.push(...(data.meetings ?? []))
    pageToken = data.next_page_token
  } while (pageToken)
  return meetings
}

export const zoomSyncStore: ZoomSyncDependencies = {
  announceMeeting: async (workspaceId, row) => {
    await announceMeetingCreated({
      workspaceId,
      meetingId: row.id,
      topic: row.topic,
      startTime: row.start_time,
      joinUrl: row.join_url,
      telegramActor: { source: "automation", name: "Zoom" },
    })
  },
  deleteMeetings: async (workspaceId, meetingRowIds, generation) => {
    if (meetingRowIds.length === 0) return
    const expected = generation ?? await captureIntegrationGeneration("zoom", workspaceId)
    await withActor({ userId: null, workspaceId, role: "moc_worker", source: { kind: "integration", name: "Zoom" } }, async (client) => {
      await assertIntegrationGeneration("zoom", workspaceId, expected, client)
      await client.query("DELETE FROM public.zoom_meetings WHERE workspace_id=$1 AND id=ANY($2::uuid[])", [workspaceId, meetingRowIds])
    })
  },
  fetchUpcomingMeetings,
  // Throws ProviderUpstreamError("not_found") only when Zoom itself names the
  // meeting as gone, which is the sync's sole authority to delete a local row.
  lookUpMeeting: async (workspaceId, zoomMeetingId, generation) => {
    const response = await proxyZoomApiRequest({ method: "GET", path: `/meetings/${zoomMeetingId}`, workspaceId, generation })
    return await response.json() as ZoomMeetingSyncRow
  },
  now: () => new Date(),
  readAdoptedMeetings: async (workspaceId, zoomMeetingIds, generation) => {
    if (zoomMeetingIds.length === 0) return []
    const expected = generation ?? await captureIntegrationGeneration("zoom", workspaceId)
    return withActor({ userId: null, workspaceId, role: "moc_worker" }, async client => {
      await assertIntegrationGeneration("zoom", workspaceId, expected, client)
      const rows = await queryRows<AdoptedMeetingSqlRow & import("pg").QueryResultRow>(
        "SELECT id,zoom_meeting_id,topic,start_time,join_url,notified_at FROM public.zoom_meetings WHERE workspace_id=$1 AND zoom_meeting_id=ANY($2::bigint[])",
        [workspaceId, zoomMeetingIds],client,
      )
      return rows.map((row) => ({
        id: row.id,
        zoom_meeting_id: parseZoomMeetingId(row.zoom_meeting_id),
        topic: row.topic,
        start_time: row.start_time,
        join_url: row.join_url,
        notified_at: row.notified_at,
      }))
    })
  },
  readTrackedMeetings: async (workspaceId) => {
    const rows = await queryRows<TrackedMeetingSqlRow & import("pg").QueryResultRow>(
      "SELECT id,zoom_meeting_id,recurrence_type,recurrence_rule,provider_details_verified,start_time,created_by,to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at FROM public.zoom_meetings WHERE workspace_id=$1", [workspaceId],
    )
    return rows.map((row) => ({
      id: row.id,
      updated_at: row.updated_at,
      zoom_meeting_id: parseZoomMeetingId(row.zoom_meeting_id),
      recurrence_type: row.recurrence_type,
      recurrence_rule: row.recurrence_rule,
      provider_details_verified: row.provider_details_verified,
      start_time: row.start_time,
      created_by: row.created_by,
    }))
  },
  upsertMeetings: async (rows) => {
    if (rows.length === 0) return
    await withActor({ userId: null, workspaceId: null, role: "moc_worker", source: { kind: "integration", name: "Zoom" } }, async (client) => {
      for (const row of rows) {
        const generation = row.generation ?? await captureIntegrationGeneration('zoom', row.workspace_id)
        await assertIntegrationGeneration('zoom', row.workspace_id, generation, client)
        const fields = ['topic','description','meeting_type','start_time','duration','timezone','join_url','password','recurrence_type','recurrence_interval','recurrence_days','recurrence_rule','provider_occurrences','provider_details_verified','waiting_room','mute_on_entry','continuous_chat']
        const provided = fields.filter(field => Object.hasOwn(row,field))
        const columns = ['workspace_id','zoom_connection_id','zoom_meeting_id','created_by',...provided]
        const values = columns.map(field => ['recurrence_rule','provider_occurrences'].includes(field) && row[field] !== null ? JSON.stringify(row[field]) : row[field])
        const assignments = ['zoom_connection_id',...provided].map(field => `${field}=EXCLUDED.${field}`).join(',')
        await client.query(`INSERT INTO public.zoom_meetings(${columns.join(',')}) VALUES(${columns.map((_,index)=>`$${index+1}`).join(',')})
          ON CONFLICT(workspace_id,zoom_meeting_id) DO UPDATE SET ${assignments},updated_at=now()
          WHERE (NOT $${values.length+1}::boolean OR public.zoom_meetings.updated_at=$${values.length+2}::timestamptz)`,
          [...values,row.expected_updated_at !== undefined,row.expected_updated_at ?? null])
      }
    })
  },
}
