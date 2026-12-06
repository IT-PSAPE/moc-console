import type { ZoomMeeting, ZoomProviderMeeting } from '@moc/types/streams/zoom'
import { assertZoomMeetingDetail, hasCompleteZoomCreateDetails, zoomMeetingFields, zoomMeetingPersistenceFields } from '@moc/utils/zoom-meeting-fields'
import { getCurrentWorkspaceId } from './current-workspace'
import { moc } from '@/lib/moc-client'
import { zoomApiFetch } from '@/lib/zoom-client'
import { providerRequestError } from '@/lib/provider-request-error'
import { notifyMeetingCreated } from './notify-event'
import { getZoomMeetingsToVerify, isCurrentOrUpcomingMeeting } from './zoom-meeting-reconciliation'
import { queueZoomMeetingOperation } from './zoom-meeting-operation-queue'
import { fetchZoomConnection, fetchZoomMeetings } from './fetch-zoom'

type MeetingLookup = { status: 'present'; meeting: ZoomProviderMeeting } | { status: 'absent' | 'unknown' }

/** Only Zoom's explicit missing-meeting code proves cancellation. Never replace details with a list summary. */
async function lookUpZoomMeeting(id: number, workspaceId: string, generation: string): Promise<MeetingLookup> {
  const response = await zoomApiFetch(`/meetings/${id}`, { workspaceId, generation })
  if (response.ok) {
    const meeting = await response.json() as ZoomProviderMeeting
    assertZoomMeetingDetail(meeting, id)
    return { status: 'present', meeting }
  }
  const error = await providerRequestError(response, 'Failed to read the Zoom meeting')
  if (error.needsConnection || error.needsConfiguration || error.code === 'stale_connection') throw error
  return { status: error.isMissingUpstream ? 'absent' : 'unknown' }
}

export async function syncZoomMeetings(requestedWorkspaceId?: string): Promise<ZoomMeeting[]> {
  const workspaceId = requestedWorkspaceId ?? await getCurrentWorkspaceId()
  return queueZoomMeetingOperation(workspaceId, () => syncZoomMeetingsWithinOperation(workspaceId))
}

export async function syncZoomMeetingsWithinOperation(workspaceId: string): Promise<ZoomMeeting[]> {
  const connection = await fetchZoomConnection(workspaceId)
  if (!connection) throw new Error('Zoom is not connected for this workspace')
  const generation = connection.generation
  const session = await moc.auth.getSession()
  if (!session?.user) throw new Error('Not authenticated')
  // The exact local versions are captured before provider I/O.
  const existing = await fetchZoomMeetings(workspaceId)
  const tracked = new Map(existing.map(meeting => [meeting.zoomMeetingId, meeting]))
  const summaries: ZoomProviderMeeting[] = []
  let pageToken: string | undefined
  do {
    const suffix = pageToken ? `&next_page_token=${encodeURIComponent(pageToken)}` : ''
    const response = await zoomApiFetch(`/users/me/meetings?type=upcoming&page_size=300${suffix}`, { workspaceId, generation })
    if (!response.ok) throw await providerRequestError(response, 'Failed to fetch Zoom meetings')
    const page = await response.json() as { meetings?: ZoomProviderMeeting[]; next_page_token?: string }
    summaries.push(...(page.meetings ?? []))
    pageToken = page.next_page_token
  } while (pageToken)
  const candidates = new Set(summaries.map(meeting => meeting.id))
  const localRows = existing.map(meeting => ({ id: meeting.id, zoom_meeting_id: meeting.zoomMeetingId, recurrence_type: meeting.recurrenceType, start_time: meeting.startTime }))
  for (const missing of getZoomMeetingsToVerify(localRows, candidates)) candidates.add(missing.zoomMeetingId)
  const records: Record<string, unknown>[] = []
  const cancelled: string[] = []
  const adopted = new Set<number>()
  for (const id of candidates) {
    const lookup = await lookUpZoomMeeting(id, workspaceId, generation)
    const previous = tracked.get(id)
    if (lookup.status === 'absent' && previous) cancelled.push(previous.id)
    if (lookup.status !== 'present') continue
    const fields = zoomMeetingFields(lookup.meeting, previous)
    const row = { ...zoomMeetingPersistenceFields(fields), provider_details_verified: previous?.providerDetailsVerified === true || hasCompleteZoomCreateDetails(lookup.meeting), workspace_id: workspaceId, expected_updated_at: previous?.updatedAt ?? null }
    if (previous || isCurrentOrUpcomingMeeting({ meeting_type: fields.meetingType ?? 'scheduled', start_time: fields.startTime ?? null, duration: fields.duration ?? 60 })) {
      records.push(row)
      if (!previous) adopted.add(id)
    }
  }
  if (records.length) await moc.streams.upsertZoomMeetings(records, workspaceId, generation)
  if (cancelled.length) await moc.streams.deleteZoomMeetingsByIds(cancelled, workspaceId, generation)
  if ((await fetchZoomConnection(workspaceId))?.generation !== generation) throw new Error('The Zoom connection changed. Refresh meetings and try again.')
  const synced = await fetchZoomMeetings(workspaceId)
  for (const meeting of synced) if (adopted.has(meeting.zoomMeetingId)) void notifyMeetingCreated(meeting.id)
  return synced
}
