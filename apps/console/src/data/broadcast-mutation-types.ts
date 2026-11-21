import type { BroadcastItem, BroadcastKind } from "@moc/types/broadcast/broadcast"
import type { BroadcastMutationAttempt } from "./broadcast-attempt"
import type { BroadcastUploadFile, BroadcastUploadStatusChange } from "./broadcast-upload"

export type BroadcastPlaylistUpdateItem =
  | { id: string; source: "existing"; captionFile?: File | null }
  | (BroadcastUploadFile & { source: "upload" })

export type CreateBroadcastParams = {
  workspaceId: string
  attempt?: BroadcastMutationAttempt
  title: string
  description: string
  kind: BroadcastKind
  files: BroadcastUploadFile[]
  onUploadStatusChange?: BroadcastUploadStatusChange
  signal?: AbortSignal
}

export type UpdateBroadcastParams = {
  id: string
  workspaceId: string
  attempt?: BroadcastMutationAttempt
  expectedUpdatedAt: string
  title: string
  description: string
  kind: BroadcastKind
  currentItems: BroadcastItem[]
  items: BroadcastPlaylistUpdateItem[]
  onUploadStatusChange?: BroadcastUploadStatusChange
  signal?: AbortSignal
}

export type DeleteBroadcastParams = { id: string; workspaceId: string; expectedUpdatedAt: string }
export type DeleteBroadcastResult = { storageCleanupError: Error | null }

