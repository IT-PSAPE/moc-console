import { useEffect } from "react"
import { syncZoomMeetings } from "@/data/mutate-zoom"
import { useStreams } from "@/features/streams/streams-provider"
import { useYouTubeOAuth } from "@/features/streams/use-youtube-oauth"
import { useZoomOAuth } from "@/features/streams/use-zoom-oauth"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { useSettingsResourceLoading } from "./settings-loading-context"
import { useWorkspace } from '@/lib/workspace-context'

export function useStreamConnections() {
  const { toast } = useFeedback()
  const { currentWorkspaceId } = useWorkspace()
  const { state, actions: { loadYouTubeConnection, loadZoomConnection, setZoomMeetings } } = useStreams()
  useSettingsResourceLoading('youtube-connection', state.isInitialLoadingConnection)
  useSettingsResourceLoading('zoom-connection', state.isInitialLoadingZoomConnection)
  const { handleOAuthCallback: handleYouTubeCallback } = useYouTubeOAuth()
  const { handleOAuthCallback: handleZoomCallback } = useZoomOAuth()

  useEffect(() => {
    let active = true
    async function load() {
      const [youtube, zoom] = await Promise.all([handleYouTubeCallback(), handleZoomCallback()])
      if (!active) return
      if (youtube.connected) toast({ title: "YouTube connected", description: youtube.workspaceId !== currentWorkspaceId ? 'Connected for the workspace where you started authorization.' : undefined, variant: "success" })
      else if (youtube.error) toast({ title: "Failed to connect YouTube", description: youtube.error, variant: "error" })
      if (zoom.connected) {
        toast({ title: "Zoom connected", description: zoom.workspaceId !== currentWorkspaceId ? 'Connected for the workspace where you started authorization.' : undefined, variant: "success" })
        try {
          if (zoom.workspaceId === currentWorkspaceId) {
            const meetings = await syncZoomMeetings()
            if (active) setZoomMeetings(meetings)
          }
        } catch (error) {
          if (active) toast({ title: "Zoom connected, but meetings could not be synced", description: getErrorMessage(error, "Refresh the Streams screen to try again."), variant: "error" })
        }
      }
      else if (zoom.error) toast({ title: "Failed to connect Zoom", description: zoom.error, variant: "error" })
      if (active) await Promise.all([loadYouTubeConnection(), loadZoomConnection()])
    }
    void load()
    return () => { active = false }
  }, [currentWorkspaceId, handleYouTubeCallback, handleZoomCallback, loadYouTubeConnection, loadZoomConnection, setZoomMeetings, toast])
}
