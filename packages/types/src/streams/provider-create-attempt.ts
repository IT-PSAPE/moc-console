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
}
