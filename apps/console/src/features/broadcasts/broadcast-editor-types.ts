import type { BroadcastMutationAttempt, BroadcastUploadStatus, BroadcastUploadStatusChange } from "@/data/mutate-broadcasts"
import type { BroadcastItem, BroadcastKind } from "@moc/types/broadcast/broadcast"

export type BroadcastEditorExistingItem = {
  key: string
  item: BroadcastItem
  source: "existing"
}

export type BroadcastEditorUploadItem = {
  captionFile?: File | null
  error?: string
  file: File
  key: string
  source: "upload"
  status: BroadcastUploadStatus
}

export type BroadcastEditorItem = BroadcastEditorExistingItem | BroadcastEditorUploadItem

export type BroadcastEditorErrors = {
  playlist?: string
  title?: string
}

export type BroadcastFormSubmit = {
  attempt?: BroadcastMutationAttempt
  description: string
  items: BroadcastEditorItem[]
  kind: BroadcastKind
  onUploadStatusChange: BroadcastUploadStatusChange
  title: string
  signal?: AbortSignal
}

export type BroadcastUploadSubmit = {
  attempt?: BroadcastMutationAttempt
  items: BroadcastEditorItem[]
  onUploadStatusChange: BroadcastUploadStatusChange
  signal?: AbortSignal
}
