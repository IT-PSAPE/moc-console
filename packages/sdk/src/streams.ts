import type { Stream, StreamPreset, YouTubeConnection } from "@moc/types/streams/stream"
import type { ZoomConnection, ZoomMeeting } from "@moc/types/streams/zoom"
import type { MocTransport } from "./transport"
import type { YouTubeStreamDetails } from "@moc/types/streams/youtube"
import type { YouTubePlaylist } from "@moc/types/streams/stream"
import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"

export type StreamRecord = Record<string, unknown>

export function createStreamsClient(transport: MocTransport) {
  return {
    beginProviderCreateAttempt(input: Pick<ProviderCreateAttempt, "id" | "localId" | "provider" | "generation" | "fingerprint"> & Partial<Pick<ProviderCreateAttempt, "notifyDestinations">>, workspaceId: string) {
      return transport.call<ProviderCreateAttempt>("streams", "beginProviderCreateAttempt", input, workspaceId)
    },
    checkpointProviderCreateAttempt(input: Pick<ProviderCreateAttempt, "id" | "provider" | "generation" | "revision" | "stage" | "operation" | "remoteIds" | "message">, workspaceId: string) {
      return transport.call<ProviderCreateAttempt>("streams", "checkpointProviderCreateAttempt", input, workspaceId)
    },
    acknowledgeProviderCreateAttempt(id: string, provider: "youtube" | "zoom", workspaceId: string): Promise<void> {
      return transport.call("streams", "acknowledgeProviderCreateAttempt", { id, provider }, workspaceId)
    },
    getUnconfirmedYouTubeCreateAttempt(workspaceId: string): Promise<ProviderCreateAttempt | null> {
      return transport.call<ProviderCreateAttempt | null>("streams", "getUnconfirmedYouTubeCreateAttempt", {}, workspaceId)
    },
    hydrateYouTubeBroadcasts(ids: string[], workspaceId: string, generation: string) {
      return transport.call<YouTubeStreamDetails[]>("streams", "hydrateYouTubeBroadcasts", { ids, generation }, workspaceId)
    },
    listYouTubePlaylists(workspaceId: string, generation?: string) {
      return transport.call<YouTubePlaylist[]>("streams", "listYouTubePlaylists", { generation }, workspaceId)
    },
    setStreamRequest(id: string, requestId: string | null, expectedRequestId: string | null, workspaceId?: string): Promise<void> {
      return transport.call("streams", "setStreamRequest", { id, requestId, expectedRequestId }, workspaceId)
    },
    setMeetingRequest(id: string, requestId: string | null, expectedRequestId: string | null, workspaceId?: string): Promise<void> {
      return transport.call("streams", "setMeetingRequest", { id, requestId, expectedRequestId }, workspaceId)
    },
    listStreams(workspaceId?: string) {
      return transport.call<Stream[]>("streams", "list", {}, workspaceId)
    },
    getStream(id: string, workspaceId?: string) {
      return transport.call<Stream | null>("streams", "get", { id }, workspaceId)
    },
    listZoomMeetings(workspaceId?: string) {
      return transport.call<ZoomMeeting[]>("streams", "listZoomMeetings", {}, workspaceId)
    },
    getZoomMeeting(id: string, workspaceId?: string) {
      return transport.call<ZoomMeeting | null>("streams", "getZoomMeeting", { id }, workspaceId)
    },
    getYouTubeConnection(workspaceId?: string) {
      return transport.call<YouTubeConnection | null>("streams", "getYouTubeConnection", {}, workspaceId)
    },
    getZoomConnection(workspaceId?: string) {
      return transport.call<ZoomConnection | null>("streams", "getZoomConnection", {}, workspaceId)
    },
    insertStream(record: StreamRecord, workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "insertStream", { record, generation }, workspaceId)
    },
    updateStream(id: string, record: StreamRecord, workspaceId?: string, expectedUpdatedAt?: string, generation?: string) {
      return transport.call<void>("streams", "updateStream", { id, record, expectedUpdatedAt, generation }, workspaceId)
    },
    deleteStream(id: string, workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "deleteStream", { id, generation }, workspaceId)
    },
    // Sync rows may supply expected_updated_at: null adopts only, a timestamp
    // guards an existing row, and omission retains the legacy upsert contract.
    upsertStreams(records: StreamRecord[], workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "upsertStreams", { records, generation }, workspaceId)
    },
    deleteStreamsByBroadcastIds(ids: string[], workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "deleteStreamsByBroadcastIds", { ids, generation }, workspaceId)
    },
    updateYouTubePresets(presets: StreamPreset, workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "updateYouTubePresets", { presets, generation }, workspaceId)
    },
    insertZoomMeeting(record: StreamRecord, workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "insertZoomMeeting", { record, generation }, workspaceId)
    },
    updateZoomMeeting(id: string, record: StreamRecord, workspaceId?: string, expectedUpdatedAt?: string, generation?: string) {
      return transport.call<void>("streams", "updateZoomMeeting", { id, record, expectedUpdatedAt, generation }, workspaceId)
    },
    deleteZoomMeeting(id: string, workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "deleteZoomMeeting", { id, generation }, workspaceId)
    },
    // Uses the same omitted/null/timestamp snapshot contract as upsertStreams.
    upsertZoomMeetings(records: StreamRecord[], workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "upsertZoomMeetings", { records, generation }, workspaceId)
    },
    deleteZoomMeetingsByIds(ids: string[], workspaceId?: string, generation?: string) {
      return transport.call<void>("streams", "deleteZoomMeetingsByIds", { ids, generation }, workspaceId)
    },
  }
}
