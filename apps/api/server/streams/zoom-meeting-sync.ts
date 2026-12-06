import { IntegrationConnectionChangedError } from '@moc/backend/integrations/connection-generation'
import { assertZoomMeetingDetail } from '@moc/utils/zoom-meeting-fields'
import { ProviderUpstreamError } from '../provider-failure.js'
import { announceAdoptedEntities } from './announce-adopted.js'
import { getZoomMeetingsToVerify, isCurrentOrUpcomingMeeting } from './meeting-reconciliation.js'
import { toZoomMeetingUpsertRow, type ZoomMeetingSyncRow, type ZoomMeetingUpsertRow } from './meeting-row.js'
import type { ZoomSyncConnection } from './provider-connections.js'
import { classifySyncFailure, type SyncFailureReason } from './sync-failure.js'
import { emptyProviderSyncResult, type ProviderSyncResult } from './sync-summary.js'
import { zoomSyncStore, type ZoomSyncDependencies } from './zoom-sync-store.js'

/** Hydrate every list summary and verify missing tracked rows before changing any local row. */
export async function syncWorkspaceZoomMeetings(connection: ZoomSyncConnection, dependencies: ZoomSyncDependencies = zoomSyncStore): Promise<ProviderSyncResult> {
  const { connectedBy, workspaceId, zoomConnectionId, generation } = connection
  const result = emptyProviderSyncResult()
  const tracked = await dependencies.readTrackedMeetings(workspaceId)
  const upcoming = await dependencies.fetchUpcomingMeetings(workspaceId, generation)
  const versions = new Map(tracked.map(row => [row.zoom_meeting_id, row.updated_at]))
  const byProvider = new Map(tracked.map(row => [row.zoom_meeting_id, row]))
  const candidates = new Set(upcoming.map(meeting => meeting.id))
  for (const missing of getZoomMeetingsToVerify(tracked, candidates, dependencies.now())) candidates.add(missing.zoomMeetingId)
  const details: ZoomMeetingSyncRow[] = []
  const cancelled: string[] = []
  const detailFailures = new Map<SyncFailureReason, number>()
  for (const id of candidates) {
    try {
      const detail = await dependencies.lookUpMeeting(workspaceId, id, generation)
      assertZoomMeetingDetail(detail, id)
      details.push(detail)
    } catch (error) {
      if (error instanceof ProviderUpstreamError && error.kind === 'not_found') {
        const previous = byProvider.get(id)
        if (previous) cancelled.push(previous.id)
        continue
      }
      const outcome = classifySyncFailure(error)
      if (error instanceof IntegrationConnectionChangedError || outcome.quiet || outcome.terminalForProvider || outcome.reason === 'upstream_timed_out' || outcome.reason === 'credentials_unavailable') throw error
      detailFailures.set(outcome.reason, (detailFailures.get(outcome.reason) ?? 0) + 1)
    }
  }
  const payloads: ZoomMeetingUpsertRow[] = []
  const adopted = new Set<number>()
  for (const meeting of details) {
    const previous = byProvider.get(meeting.id)
    const row = toZoomMeetingUpsertRow(meeting, workspaceId, zoomConnectionId, previous?.created_by ?? connectedBy, { recurrenceRule: previous?.recurrence_rule, startTime: previous?.start_time, providerDetailsVerified: previous?.provider_details_verified })
    if (previous || isCurrentOrUpcomingMeeting({ meeting_type: row.meeting_type ?? 'scheduled', start_time: row.start_time ?? null, duration: row.duration ?? 60 }, dependencies.now())) {
      payloads.push({ ...row, expected_updated_at: versions.get(meeting.id) ?? null, generation })
      if (!previous) adopted.add(meeting.id)
    }
  }
  if (payloads.length) await dependencies.upsertMeetings(payloads)
  result.reconciled = payloads.length - adopted.size
  if (cancelled.length) {
    await dependencies.deleteMeetings(workspaceId, cancelled, generation)
    result.deleted = cancelled.length
  }
  if (adopted.size) {
    const rows = await dependencies.readAdoptedMeetings(workspaceId, [...adopted], generation)
    result.adopted = rows.length
    await announceAdoptedEntities('zoom', workspaceId, rows, row => dependencies.announceMeeting(workspaceId, row), result)
  }
  if (detailFailures.size) result.detailFailures = Array.from(detailFailures, ([reason, count]) => ({ reason, count }))
  return result
}
