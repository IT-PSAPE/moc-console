import type { ZoomProviderMeeting } from "@moc/types/streams/zoom"
import { zoomApiFetch } from "@/lib/zoom-client"
import { providerRequestError } from "@/lib/provider-request-error"

/** A meeting as Zoom lists it; the list also reports when each meeting was created. */
export type ZoomMeetingSummary = ZoomProviderMeeting & { created_at?: string }

/** Every upcoming meeting of the connected Zoom user, across all pages. */
export async function listUpcomingZoomMeetings(workspaceId: string, generation: string): Promise<ZoomMeetingSummary[]> {
  const meetings: ZoomMeetingSummary[] = []
  let pageToken: string | undefined
  do {
    const suffix = pageToken ? `&next_page_token=${encodeURIComponent(pageToken)}` : ""
    const response = await zoomApiFetch(`/users/me/meetings?type=upcoming&page_size=300${suffix}`, { workspaceId, generation })
    if (!response.ok) throw await providerRequestError(response, "Failed to fetch Zoom meetings")
    const page = await response.json() as { meetings?: ZoomMeetingSummary[]; next_page_token?: string }
    meetings.push(...(page.meetings ?? []))
    pageToken = page.next_page_token
  } while (pageToken)
  return meetings
}
