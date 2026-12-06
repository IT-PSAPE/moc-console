import type { YouTubeBroadcastSyncRow } from "@moc/utils/youtube-broadcast"
import { moc } from "@/lib/moc-client"
import { fetchAuthenticatedChannelId } from "@/lib/youtube-client"
import { fetchYouTubeBroadcasts } from "./fetch-youtube-broadcasts"

export type YouTubeBroadcastReview = {
  channelId: string
  channelTitle: string
  broadcasts: YouTubeBroadcastSyncRow[]
}

function assertCurrentConnection(connection: Awaited<ReturnType<typeof moc.streams.getYouTubeConnection>>, workspaceId: string, generation: string): asserts connection is NonNullable<typeof connection> {
  if (!connection || connection.workspaceId !== workspaceId) throw new Error("YouTube is not connected for this workspace.")
  if (connection.generation !== generation) throw new Error("The YouTube connection changed after this request started. Review the original channel directly in YouTube Studio.")
}

/** Reads the connected channel's active and upcoming broadcasts without syncing or adopting them. */
export async function fetchYouTubeBroadcastReview(workspaceId: string, generation: string, signal: AbortSignal): Promise<YouTubeBroadcastReview> {
  signal.throwIfAborted()
  const connection = await moc.streams.getYouTubeConnection(workspaceId)
  assertCurrentConnection(connection, workspaceId, generation)

  const channelId = await fetchAuthenticatedChannelId(workspaceId, generation, signal)
  if (!channelId) throw new Error("The YouTube channel could not be verified for this request. Review the original channel directly in YouTube Studio.")
  if (channelId !== connection.channelId) throw new Error("The connected YouTube channel does not match this workspace connection. Reconnect the original channel before reviewing it.")

  const broadcasts = await fetchYouTubeBroadcasts(workspaceId, generation, signal)
  signal.throwIfAborted()
  const currentConnection = await moc.streams.getYouTubeConnection(workspaceId)
  assertCurrentConnection(currentConnection, workspaceId, generation)
  if (currentConnection.channelId !== channelId) throw new Error("The YouTube channel changed while broadcasts were loading. Review again after reconnecting the original channel.")

  return { channelId, channelTitle: currentConnection.channelTitle, broadcasts }
}
