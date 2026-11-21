import { ProviderCreateOutcomeError } from "@/data/provider-create-attempt"
import { createStreamPreset } from "./stream-preset"
import { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { createStream, deleteStream, saveStreamPreset, syncStreamsFromYouTube, updateStream, uploadStreamThumbnail } from "@/data/mutate-streams"
import { useWorkspace } from "@/lib/workspace-context"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { getErrorMessage } from "@moc/utils/get-error-message"
import type { Stream } from "@moc/types/streams/stream"
import type { StreamFormData } from "./use-stream-form"
import { useProviderSync } from "./use-provider-sync"
import { useProviderFailure } from "./use-provider-failure"
import { useStreamFilters } from "./use-stream-filters"
import { useStreams } from "./streams-provider"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { canCreateYouTubeStreams } from "@/data/youtube-broadcast-reconciliation"

async function getPresetThumbnailUrl(thumbnail: StreamFormData["thumbnail"], workspaceId: string, signal: AbortSignal): Promise<string | null> {
  signal.throwIfAborted()
  if (!thumbnail) return null
  if (thumbnail.origin === "file") {
    return uploadStreamThumbnail(thumbnail.blob, { workspaceId, signal }).catch(() => {
      signal.throwIfAborted()
      return null
    })
  }
  return thumbnail.sourceUrl
}

export function useYouTubeStreams(searchQuery: string) {
  const navigate = useNavigate()
  const { role, currentWorkspaceId } = useWorkspace()
  const { start: startTask, finish: finishTask } = useTaskLifetime(currentWorkspaceId ?? "none")
  const { toast } = useFeedback()
  const {
    state: { streams, youtubeConnection, isLoadingStreams, isLoadingConnection, isInitialLoadingStreams, isInitialLoadingConnection, streamsError, youtubeConnectionError },
    actions: { loadStreams, loadYouTubeConnection, syncStream, removeStream, setStreams, setYouTubeConnection },
  } = useStreams()
  const filters = useStreamFilters(streams)
  const { setSearch } = filters
  const [modalOpen, setModalOpen] = useState(false)
  const [editingStream, setEditingStream] = useState<Stream | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const providerFailure = useProviderFailure(youtubeConnection, setYouTubeConnection)
  const connectionNeedsReauth = youtubeConnection?.status === "reauth_required"
  const needsReauth = connectionNeedsReauth || providerFailure.meta.needsConnection
  const canCreate = canCreateYouTubeStreams(role) && !needsReauth
  const canSync = role?.can_read === true && role.can_create && role.can_update && role.can_delete && !needsReauth

  const actionableErrorMessage = useCallback((error: unknown, fallback: string): string => {
    return providerFailure.actions.record(error)?.message ?? getErrorMessage(error, fallback)
  }, [providerFailure.actions])

  const { state: { isSyncing, syncError }, actions: { sync: syncResource } } = useProviderSync({
    workspaceId: currentWorkspaceId,
    enabled: Boolean(youtubeConnection) && canSync,
    ready: !isLoadingStreams && !isLoadingConnection && !youtubeConnectionError,
    request: syncStreamsFromYouTube,
    applyResult: setStreams,
    clearFailure: providerFailure.actions.clear,
    describeFailure: actionableErrorMessage,
    successTitle: "Streams synced from YouTube",
    errorMessage: "Streams could not be synced from YouTube.",
  })

  const load = useCallback(async () => {
    try {
      await Promise.all([loadYouTubeConnection(), loadStreams()])
      setLoadError(null)
    } catch (error) {
      setLoadError(getErrorMessage(error, "Streams could not be loaded."))
    }
  }, [loadStreams, loadYouTubeConnection])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  useEffect(() => {
    setSearch(searchQuery)
  }, [searchQuery, setSearch])

  const guardReauthentication = useCallback(() => {
    if (!needsReauth) return false
    toast({
      title: "YouTube disconnected",
      description: "Reconnect YouTube in Settings to resume this action.",
      variant: "error",
    })
    return true
  }, [needsReauth, toast])

  const create = useCallback(async (params: StreamFormData) => {
    if (needsReauth) throw new Error("Reconnect the provider in Settings before creating this item.")
    if (!canCreate) {
      const message = "Creating a YouTube stream requires read, create, and update permission for this workspace."
      throw new Error(message)
    }
    if (!currentWorkspaceId) throw new Error("Select a workspace before creating a stream")
    const controller = startTask(params.signal)
    try {
      controller.signal.throwIfAborted()
      const { stream, thumbnailError, reconciliationWarning } = await createStream(params, currentWorkspaceId)
      syncStream(stream)
      controller.signal.throwIfAborted()
      providerFailure.actions.clear()
      if (params.savePreset) {
        const thumbnailUrl = await getPresetThumbnailUrl(params.thumbnail, currentWorkspaceId, controller.signal)
        controller.signal.throwIfAborted()
        await saveStreamPreset(createStreamPreset(params, thumbnailUrl), { workspaceId: currentWorkspaceId, signal: controller.signal }).catch(() => undefined)
        controller.signal.throwIfAborted()
      }
      toast(reconciliationWarning
        ? { title: "Stream created on YouTube", description: reconciliationWarning, variant: "warning" }
        : thumbnailError ? { title: "Stream created, but the thumbnail wasn't applied", description: thumbnailError, variant: "warning" }
        : { title: "Stream created", variant: "success" })
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason
      if (error instanceof ProviderCreateOutcomeError) throw error
      const message = actionableErrorMessage(error, "The stream could not be created.")
      throw new Error(message)
    } finally {
      finishTask(controller)
    }
  }, [actionableErrorMessage, canCreate, currentWorkspaceId, finishTask, needsReauth, providerFailure.actions, startTask, syncStream, toast])

  const update = useCallback(async (params: StreamFormData) => {
    if (!editingStream || needsReauth) throw new Error("Choose an available stream and reconnect YouTube before saving.")
    const controller = startTask(params.signal)
    try {
      controller.signal.throwIfAborted()
      const { thumbnail, signal, originalStream, ...fields } = params
      void signal
      const { stream, thumbnailError, reconciliationWarning } = await updateStream(originalStream ?? editingStream, fields, thumbnail)
      syncStream(stream)
      controller.signal.throwIfAborted()
      providerFailure.actions.clear()
      setEditingStream(null)
      if (reconciliationWarning) {
        toast({ title: "Stream updated on YouTube", description: reconciliationWarning, variant: "warning" })
      } else {
        toast(thumbnailError
          ? { title: "Stream updated, but the thumbnail wasn't applied", description: thumbnailError, variant: "warning" }
          : { title: "Stream updated", variant: "success" })
      }
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason
      const message = actionableErrorMessage(error, "The stream could not be updated.")
      throw new Error(message)
    } finally {
      finishTask(controller)
    }
  }, [actionableErrorMessage, editingStream, finishTask, needsReauth, providerFailure.actions, startTask, syncStream, toast])

  const remove = useCallback(async (stream: Stream) => {
    if (guardReauthentication()) return
    try {
      await deleteStream(stream)
      removeStream(stream.id)
      providerFailure.actions.clear()
      toast({ title: "Stream deleted", variant: "success" })
    } catch (error) {
      toast({ title: "Failed to delete stream", description: actionableErrorMessage(error, "The stream could not be deleted."), variant: "error" })
    }
  }, [actionableErrorMessage, guardReauthentication, providerFailure.actions, removeStream, toast])

  const sync = useCallback(async () => {
    if (guardReauthentication()) return
    await syncResource()
  }, [guardReauthentication, syncResource])

  function openFilters() {
    setFilterOpen(true)
  }

  function edit(stream: Stream) {
    setEditingStream(stream)
    setModalOpen(true)
  }

  function openSettings() {
    navigate("/account/settings?tab=integrations")
  }

  return {
    state: { modalOpen, editingStream, isSyncing, filterOpen, loadError: loadError ?? streamsError?.message ?? youtubeConnectionError?.message ?? null, syncError },
    actions: { setModalOpen, setFilterOpen, openFilters, edit, create, update, remove, sync, retryLoad: load, openSettings },
    meta: {
      connection: youtubeConnection,
      filters,
      isConnected: Boolean(youtubeConnection),
      needsReauth,
      canSync,
      providerFailure: providerFailure.state.failure,
      canCreate,
      isLoading: isLoadingStreams || isLoadingConnection,
      isInitialLoading: isInitialLoadingStreams || isInitialLoadingConnection,
    },
  }
}
