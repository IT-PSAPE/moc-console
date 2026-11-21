import type { StreamPreset } from "@moc/types/streams/stream"
import { getCurrentWorkspaceId } from "./current-workspace"
import { revokeToken } from "@/lib/youtube-client"
import { moc } from "@/lib/moc-client"

export async function saveStreamPreset(preset: StreamPreset, options: { workspaceId?: string; signal?: AbortSignal } = {}): Promise<void> {
  options.signal?.throwIfAborted()
  const workspaceId = options.workspaceId ?? await getCurrentWorkspaceId()
  options.signal?.throwIfAborted()
  const connection = await moc.streams.getYouTubeConnection(workspaceId)
  if (!connection) throw new Error("YouTube is not connected for this workspace")
  options.signal?.throwIfAborted()
  await moc.streams.updateYouTubePresets(preset, workspaceId, connection.generation)
}

export async function disconnectYouTube(): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId()
  await revokeToken(workspaceId)
}
