import type { NotifyDestination } from "./notify-destination.js"

export type ProviderCreateStage = "ready" | "creating" | "remote" | "persisting" | "complete" | "unconfirmed" | "reviewed"
export type ProviderCreateAttempt = {
  id: string
  localId: string
  provider: "youtube" | "zoom" | null
  workspaceId: string | null
  generation: string | null
  fingerprint: string | null
  notifyDestinations: NotifyDestination[] | null
  stage: ProviderCreateStage
  operation: string | null
  remoteIds: Partial<Record<"broadcastId" | "streamId" | "meetingId", string>>
  message: string | null
  revision: number
  /** Form values saved before the provider call, so any creator can retry. */
  draft: Record<string, unknown> | null
  createdBy: string | null
  createdByName: string | null
  /** Server timestamps; null until the attempt is first stored. */
  createdAt: string | null
  updatedAt: string | null
}
