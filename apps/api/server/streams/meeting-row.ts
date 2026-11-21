import type { ZoomMeeting, ZoomProviderMeeting } from '@moc/types/streams/zoom'
import { hasCompleteZoomCreateDetails, zoomMeetingFields, zoomMeetingPersistenceFields } from '@moc/utils/zoom-meeting-fields'

/** Only full meeting details are mapped. List summaries are hydrated first. */
export type ZoomMeetingSyncRow = ZoomProviderMeeting
export type ZoomMeetingUpsertRow = {
  expected_updated_at?: string | null
  generation?: string
  workspace_id: string
  zoom_connection_id: string
  zoom_meeting_id: number
  topic?: string
  description?: string
  meeting_type?: 'instant' | 'scheduled' | 'recurring_no_fixed' | 'recurring_fixed'
  start_time?: string | null
  duration?: number
  timezone?: string
  join_url?: string | null
  created_by: string
  [field: string]: unknown
}

/** Explicit mapping excludes host-only start_url and preserves omitted fields. */
export function toZoomMeetingUpsertRow(meeting: ZoomMeetingSyncRow, workspaceId: string, zoomConnectionId: string, createdBy: string, previous?: Partial<ZoomMeeting>): ZoomMeetingUpsertRow {
  return {
    ...zoomMeetingPersistenceFields(zoomMeetingFields(meeting, previous)),
    zoom_meeting_id: meeting.id,
    workspace_id: workspaceId,
    zoom_connection_id: zoomConnectionId,
    created_by: createdBy,
    provider_details_verified: previous?.providerDetailsVerified === true || hasCompleteZoomCreateDetails(meeting),
  }
}
