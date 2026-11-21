import type { BroadcastUploadStatusChange } from "@/data/mutate-broadcasts"
import type { BroadcastKind } from "@moc/types/broadcast/broadcast"
import { useEffect, useMemo, useRef, useState } from "react"
import type { BroadcastEditorUploadItem } from "./broadcast-editor-types"
import { checkBroadcastFiles } from "./broadcast-file-check"
import type { FilePartition, FileRejection } from "@moc/utils/file-constraints"

type BroadcastFilesOptions = { kind: BroadcastKind; scope: string }

export function useBroadcastFiles({ kind, scope }: BroadcastFilesOptions) {
  const [items, setItems] = useState<BroadcastEditorUploadItem[]>([])
  const [isChecking, setIsChecking] = useState(false)
  const [rejections, setRejections] = useState<FileRejection[]>([])
  const generation = useRef(0)
  const checking = useRef(false)

  useEffect(() => {
    reset()
    return () => {
      generation.current += 1
      checking.current = false
    }
  }, [scope])

  const uploadProgress = useMemo(() => ({
    complete: items.filter((item) => item.status === "complete").length,
    total: items.length,
  }), [items])

  async function addFiles({ acceptedFiles, rejections: constraintRejections }: FilePartition) {
    if (checking.current || (acceptedFiles.length === 0 && constraintRejections.length === 0)) return
    const requestGeneration = generation.current
    checking.current = true
    setRejections(constraintRejections)
    setIsChecking(true)
    try {
      const checked = await checkBroadcastFiles(acceptedFiles, kind)
      if (requestGeneration !== generation.current) return
      const addedItems = checked.acceptedFiles.map((file): BroadcastEditorUploadItem => ({ file, key: crypto.randomUUID(), source: "upload", status: "queued" }))
      const batchRejections = [...constraintRejections, ...checked.rejections]
      if (addedItems.length > 0) setItems((current) => [...current, ...addedItems])
      setRejections(batchRejections)

    } finally {
      if (requestGeneration === generation.current) {
        checking.current = false
        setIsChecking(false)
      }
    }
  }

  function dismissRejections() { setRejections([]) }

  function reset() {
    generation.current += 1
    checking.current = false
    setIsChecking(false)
    setItems([])
    setRejections([])
  }

  function removeItem(key: string) { setItems((current) => current.filter((item) => item.key !== key)) }

  function changeCaptions(key: string, file: File | null): void {
    setItems((current) => current.map((item) => item.key === key ? { ...item, captionFile: file } : item))
  }

  function reorderItems(activeId: string, overId: string) {
    setItems((current) => {
      const from = current.findIndex((item) => item.key === activeId)
      const to = current.findIndex((item) => item.key === overId)
      if (from < 0 || to < 0 || from === to) return current
      const next = [...current]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  function captureUploadStatus(): BroadcastUploadStatusChange {
    const currentGeneration = generation.current
    return function updateUploadStatus(clientId, status, error) {
      if (currentGeneration !== generation.current) return
      setItems((current) => current.map((item) => item.key === clientId ? { ...item, error, status } : item))
    }
  }

  function markUploadsQueued() {
    setItems((current) => current.map((item) => ({ ...item, error: undefined, status: "queued" })))
  }

  return {
    state: { isChecking, items, rejections, uploadProgress },
    actions: { addFiles, changeCaptions, dismissRejections, markUploadsQueued, removeItem, reorderItems, reset, captureUploadStatus },
  }
}
