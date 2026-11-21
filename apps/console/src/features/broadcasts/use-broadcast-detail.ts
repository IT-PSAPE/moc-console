import { useCopyFeedback } from "@/hooks/use-copy-feedback"
import { EditableConflictError } from '@/utils/editable-conflict-error'
import { compareEntityVersions } from '@/data/entity-cache-version'
import type { BroadcastMutationAttempt, BroadcastPlaylistUpdateItem, BroadcastUploadStatusChange } from "@/data/mutate-broadcasts"
import { createBroadcastAttempt, discardBroadcastAttempt } from "@/data/mutate-broadcasts"
import { arrayMove } from "@dnd-kit/sortable"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { BROADCAST_KIND_LABELS } from "@moc/types/broadcast/broadcast-constants"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import type { InlineEditSaveResult } from "@moc/ui/hooks/use-inline-editable-text"
import { formatUtcIsoInBrowserTimeZone } from "@moc/utils/browser-date-time"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { useEffect, useRef, useState } from "react"
import type { BroadcastEditorItem, BroadcastUploadSubmit } from "./broadcast-editor-types"
import { getBroadcastUploads } from "./broadcast-playlist-item-data"
import { useBroadcasts } from "./broadcasts-provider"
import { getBroadcastPublicUrl } from "./broadcast-public-url"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"

type BroadcastPersistenceOptions = {
  uploads?: BroadcastPlaylistUpdateItem[]
  caption?: { itemId: string; file: File | null }
  onUploadStatusChange?: BroadcastUploadStatusChange
  signal?: AbortSignal
  attempt?: BroadcastMutationAttempt
}
type BroadcastTextField = "title" | "description"

export function useBroadcastDetail(broadcast: Broadcast) {
  const copied = useCopyFeedback<"link">()
  const { actions: { updateBroadcast }, meta: { canUpdate, workspaceId } } = useBroadcasts()
  const { toast } = useFeedback()
  const scope = `${workspaceId ?? broadcast.workspaceId}:${broadcast.id}`
  const tasks = useTaskLifetime(scope)
  const [pending, setPending] = useState<Broadcast | null>(null)
  const [reconciled, setReconciled] = useState<Broadcast | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const savingRef = useRef(false)
  const savingControllerRef = useRef<AbortController | null>(null)
  const currentRef = useRef(broadcast)
  const authoritative = reconciled && compareEntityVersions(reconciled, broadcast) > 0 ? reconciled : broadcast
  const displayed = pending ?? authoritative
  const publicUrl = getBroadcastPublicUrl(displayed.slug)

  useEffect(() => {
    savingRef.current = false
    savingControllerRef.current = null
    setIsSaving(false)
    setPending(null)
    setReconciled(null)
    setUploadOpen(false)
    return () => {
      savingRef.current = false
      savingControllerRef.current = null
    }
  }, [scope])

  useEffect(() => {
    if (!savingRef.current && compareEntityVersions(broadcast, currentRef.current) >= 0) currentRef.current = broadcast
  }, [broadcast])

  async function persist(next: Broadcast, { uploads = [], caption, onUploadStatusChange, signal, attempt }: BroadcastPersistenceOptions = {}): Promise<void> {
    if (!canUpdate) throw new Error("You don't have permission to edit this broadcast.")
    if (savingRef.current) throw new Error("Wait for the current change to finish saving.")
    savingRef.current = true
    const controller = tasks.start(signal)
    savingControllerRef.current = controller
    setIsSaving(true)
    setPending(next)
    const current = currentRef.current
    try {
      controller.signal.throwIfAborted()
      const saved = await updateBroadcast({
        id: current.id,
        attempt,
        expectedUpdatedAt: current.updatedAt,
        currentItems: current.items,
        title: next.title,
        description: next.description,
        kind: current.kind,
        items: [...next.items.map((item): BroadcastPlaylistUpdateItem => ({
          source: "existing", id: item.id, ...(caption?.itemId === item.id ? { captionFile: caption.file } : {}),
        })), ...uploads],
        onUploadStatusChange,
        signal: controller.signal,
      })
      controller.signal.throwIfAborted()
      currentRef.current = saved
      setReconciled(saved)
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason
      if (error instanceof EditableConflictError) {
        const latest = error.latest as Broadcast
        if (latest.id === current.id && latest.workspaceId === current.workspaceId) {
          currentRef.current = latest
          setReconciled(latest)
        }
      }
      throw error
    } finally {
      tasks.finish(controller)
      if (savingControllerRef.current === controller) {
        savingControllerRef.current = null
        savingRef.current = false
        setIsSaving(false)
        setPending(null)
      }
    }
  }

  async function commit(next: Broadcast): Promise<void> {
    try {
      await persist(next)
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
      toast({ title: "Broadcast not updated", description: getErrorMessage(error, "The change could not be saved."), variant: "error" })
    }
  }

  async function saveText(field: BroadcastTextField, value: string, observedValue: string): Promise<InlineEditSaveResult> {
    const current = currentRef.current
    if (value === current[field]) return
    if (observedValue !== current[field]) return { latest: current[field] }
    try {
      await persist({ ...current, [field]: value })
    } catch (error) {
      if (error instanceof EditableConflictError) {
        const latest = currentRef.current[field]
        if (latest === value) return
        if (latest !== observedValue) return { latest }
      }
      throw error
    }
  }

  function saveTitle(value: string, observedValue: string): Promise<InlineEditSaveResult> {
    const title = value.trim()
    return title ? saveText("title", title, observedValue) : Promise.resolve()
  }

  function saveDescription(value: string, observedValue: string): Promise<InlineEditSaveResult> {
    return saveText("description", value.trim(), observedValue)
  }

  function reorderItem(activeId: string, overId: string): void {
    const current = currentRef.current
    const from = current.items.findIndex((item) => `existing:${item.id}` === activeId)
    const to = current.items.findIndex((item) => `existing:${item.id}` === overId)
    if (from < 0 || to < 0 || from === to || savingRef.current) return
    void commit({ ...current, items: arrayMove(current.items, from, to) })
  }

  function removeItem(key: string): void {
    const current = currentRef.current
    if (current.items.length <= 1 || savingRef.current) return
    void commit({ ...current, items: current.items.filter((item) => `existing:${item.id}` !== key) })
  }

  async function changeCaptions(key: string, file: File | null): Promise<void> {
    const current = currentRef.current
    if (!canUpdate || current.kind !== "video" || savingRef.current) return
    const item = current.items.find((entry) => `existing:${entry.id}` === key)
    if (!item || (!file && !item.captions)) return
    const attempt = createBroadcastAttempt()
    try {
      await persist(current, { caption: { itemId: item.id, file }, attempt })
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
      toast({ title: "Captions not updated", description: getErrorMessage(error, "The change could not be saved."), variant: "error" })
    } finally {
      await discardBroadcastAttempt(attempt, current)
    }
  }

  function openUpload(): void {
    if (canUpdate && !savingRef.current) setUploadOpen(true)
  }

  function changeUploadOpen(open: boolean): void {
    if (!savingRef.current) setUploadOpen(open)
  }

  async function submitUploads({ attempt, items, onUploadStatusChange, signal }: BroadcastUploadSubmit): Promise<void> {
    const uploads = getBroadcastUploads(items).map((file): BroadcastPlaylistUpdateItem => ({ source: "upload", ...file }))
    if (uploads.length === 0) return
    await persist(currentRef.current, { uploads, onUploadStatusChange, signal, attempt })
    signal?.throwIfAborted()
    toast({ title: "Files added to broadcast", variant: "success" })
  }

  async function copyPublicUrl(): Promise<void> {
    await copied.actions.copy(publicUrl, "link")
  }

  const items: BroadcastEditorItem[] = displayed.items.map((item) => ({ item, key: `existing:${item.id}`, source: "existing" }))

  return {
    state: { broadcast: displayed, copiedField: copied.state.copiedField, isSaving, items, uploadOpen },
    actions: { changeCaptions, changeUploadOpen, copyPublicUrl, openUpload, removeItem, reorderItem, saveDescription, saveTitle, submitUploads },
    meta: {
      canEdit: canUpdate,
      itemKeys: items.map((item) => item.key),
      playlistLabel: `${BROADCAST_KIND_LABELS[displayed.kind]} · ${items.length} ${items.length === 1 ? "item" : "items"}`,
      publicUrl,
      updatedAt: formatUtcIsoInBrowserTimeZone(displayed.updatedAt, { dateStyle: "medium", timeStyle: "short" }),
    },
  }
}
