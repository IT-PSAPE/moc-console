import { useCallback } from "react"
import { disconnectYouTube } from "@/data/mutate-streams"
import { useWorkspace } from "@/lib/workspace-context"
import { useStreams } from "./streams-provider"
import { useYouTubeOAuth } from "./use-youtube-oauth"
import { useProviderDisconnect } from './use-provider-disconnect'

export function useYouTubeConnection() {
  const { role } = useWorkspace()
  const {
    state: { youtubeConnection, isLoadingConnection },
    actions: { setYouTubeConnection },
  } = useStreams()
  const { startOAuthFlow } = useYouTubeOAuth()
  const clearConnection = useCallback(() => setYouTubeConnection(null), [setYouTubeConnection])
  const { isDisconnecting, disconnect } = useProviderDisconnect({ connection: youtubeConnection, provider: 'YouTube', resource: 'youtube-connection', request: disconnectYouTube, onDisconnected: clearConnection })

  return {
    state: { isDisconnecting },
    actions: { connect: startOAuthFlow, disconnect },
    meta: { connection: youtubeConnection, isLoading: isLoadingConnection, canManage: role?.can_manage_roles === true },
  }
}
