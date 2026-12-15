import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { listUpcomingZoomMeetings } from "./list-upcoming-zoom-meetings"
import { acknowledgeProviderCreateAttempt, checkpointProviderCreateAttempt } from "./provider-create-attempt"
import { fetchZoomMeetings } from "./fetch-zoom"
import { matchUnconfirmedCreation } from "./match-unconfirmed-creation"

/**
 * Before a saved Zoom creation is sent again, looks for the meeting it already
 * made. A known meeting id is used as is; an unconfirmed creation without one
 * is matched by topic and time. A meeting Console already saved, by this
 * creation or by sync, closes the creation and is returned. An unsaved match
 * is recorded on the creation so the normal resume path finishes it. Nothing
 * found returns null, and a failed lookup throws so nothing is created blindly.
 */
export async function reconcileUnconfirmedZoomCreate(attempt: ProviderCreateAttempt, topic: string): Promise<ZoomMeeting | null> {
  if (!attempt.workspaceId || !attempt.generation) return null
  const known = attempt.remoteIds.meetingId
  if (!known && attempt.stage !== "unconfirmed") return null
  const found = known ?? matchUnconfirmedCreation((await listUpcomingZoomMeetings(attempt.workspaceId, attempt.generation)).map((meeting) => ({ id: String(meeting.id), title: meeting.topic ?? "", createdAt: meeting.created_at })), attempt, topic)
  if (!found) return null
  const local = (await fetchZoomMeetings(attempt.workspaceId)).find((meeting) => String(meeting.zoomMeetingId) === found)
  if (local) {
    await acknowledgeProviderCreateAttempt(attempt)
    Object.assign(attempt, { stage: "reviewed" })
    return local
  }
  if (!known) await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, remoteIds: { meetingId: found }, message: null })
  return null
}
