import { useCallback } from "react"
import { disconnectZoom } from "@/data/mutate-zoom"
import { useWorkspace } from "@/lib/workspace-context"
import { useStreams } from "./streams-provider"
import { useZoomOAuth } from "./use-zoom-oauth"
import { useProviderDisconnect } from './use-provider-disconnect'

export function useZoomConnection() {
  const { role } = useWorkspace()
  const {
    state: { zoomConnection, isLoadingZoomConnection },
    actions: { setZoomConnection, setZoomMeetings },
  } = useStreams()
  const { startOAuthFlow } = useZoomOAuth()
  const clearConnection = useCallback(() => { setZoomConnection(null); setZoomMeetings([]) }, [setZoomConnection, setZoomMeetings])
  const { isDisconnecting, disconnect } = useProviderDisconnect({ connection: zoomConnection, provider: 'Zoom', resource: 'zoom-connection', request: disconnectZoom, onDisconnected: clearConnection })

  return {
    state: { isDisconnecting },
    actions: { connect: startOAuthFlow, disconnect },
    meta: { connection: zoomConnection, isLoading: isLoadingZoomConnection, canManage: role?.can_manage_roles === true },
  }
}
