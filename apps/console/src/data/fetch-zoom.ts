import type { ZoomConnection, ZoomMeeting } from "@moc/types/streams/zoom"
import { zoomMeetingReconciliationWarning } from "@moc/utils/zoom-meeting-fields"
import { moc } from "@/lib/moc-client"
import { getCurrentWorkspaceId } from "./current-workspace"

export async function fetchZoomConnection(workspaceId?: string): Promise<ZoomConnection | null> {
  const resolvedWorkspaceId = workspaceId ?? await getCurrentWorkspaceId()
  return moc.streams.getZoomConnection(resolvedWorkspaceId)
}

export async function fetchZoomMeetings(workspaceId?: string): Promise<ZoomMeeting[]> {
  const meetings = await moc.streams.listZoomMeetings(workspaceId)
  return meetings.map(meeting => ({ ...meeting, reconciliationWarning: zoomMeetingReconciliationWarning(meeting.providerDetailsVerified) }))
}

export async function fetchZoomMeetingById(id: string, workspaceId?: string): Promise<ZoomMeeting | undefined> {
  const meeting = await moc.streams.getZoomMeeting(id, workspaceId)
  return meeting ? { ...meeting, reconciliationWarning: zoomMeetingReconciliationWarning(meeting.providerDetailsVerified) } : undefined
}
