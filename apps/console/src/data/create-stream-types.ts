import type { Stream, StreamPrivacy, LatencyPreference } from "@moc/types/streams/stream"
import type { NotifyDestination } from "@moc/types/streams"
import type { ProviderCreateAttempt } from "./provider-create-attempt"
import type { ThumbnailSource } from "./stream-thumbnail"

export type CreateStreamParams = {
  createAttempt?: ProviderCreateAttempt
  requestId?: string;
  title: string
  description: string
  privacyStatus: StreamPrivacy
  isForKids: boolean
  scheduledStartTime: string | null
  categoryId: string | null
  tags: string[]
  latencyPreference: LatencyPreference
  enableDvr: boolean
  enableEmbed: boolean
  enableAutoStart: boolean
  enableAutoStop: boolean
  playlistId: string | null
  thumbnail: ThumbnailSource
  // Optional per-stream override of the Telegram notification destination.
  notifyDestinations?: NotifyDestination[]
}

export type StreamMutationResult = { stream: Stream; thumbnailError: string | null; reconciliationWarning: string | null }
