import { ProviderCreateOutcomeError } from "@/data/provider-create-attempt"
import { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { createZoomMeeting, deleteZoomMeeting, syncZoomMeetings, updateZoomMeeting, type CreateMeetingParams } from "@/data/mutate-zoom"
import { useWorkspace } from "@/lib/workspace-context"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { getErrorMessage } from "@moc/utils/get-error-message"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { useStreams } from "./streams-provider"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useProviderSync } from "./use-provider-sync"
import { useProviderFailure } from "./use-provider-failure"
import { useZoomMeetingFilters } from "./use-zoom-meeting-filters"
import { canCreateZoomMeetings, canReconcileZoomMeetings } from "@/data/zoom-meeting-reconciliation"

export function useZoomMeetings(searchQuery: string) {
  const navigate = useNavigate()
  const { role, currentWorkspaceId } = useWorkspace()
  const { toast } = useFeedback()
  const { start: startTask, finish: finishTask } = useTaskLifetime(currentWorkspaceId ?? "none")
  const {
    state: { zoomConnection, zoomMeetings, isLoadingZoomConnection, isLoadingZoomMeetings, isInitialLoadingZoomConnection, isInitialLoadingZoomMeetings, zoomConnectionError, zoomMeetingsError },
    actions: { loadZoomConnection, loadZoomMeetings, syncMeeting, removeMeeting, setZoomMeetings, setZoomConnection },
  } = useStreams()
  const filters = useZoomMeetingFilters(zoomMeetings)
  const { setSearch } = filters
  const [modalOpen, setModalOpen] = useState(false)
  const [editingMeeting, setEditingMeeting] = useState<ZoomMeeting | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const providerFailure = useProviderFailure(zoomConnection, setZoomConnection)
  const connectionNeedsReauth = zoomConnection?.status === "reauth_required"
  const needsReauth = connectionNeedsReauth || providerFailure.meta.needsConnection
  const canCreate = canCreateZoomMeetings(role) && !needsReauth
  const canSync = canReconcileZoomMeetings(role) && !needsReauth

  const actionableErrorMessage = useCallback((error: unknown, fallback: string): string => {
    return providerFailure.actions.record(error)?.message ?? getErrorMessage(error, fallback)
  }, [providerFailure.actions])

  const { state: { isSyncing, syncError }, actions: { sync: syncResource } } = useProviderSync({
    workspaceId: currentWorkspaceId,
    enabled: Boolean(zoomConnection) && canSync,
    ready: !isLoadingZoomMeetings && !isLoadingZoomConnection && !zoomConnectionError,
    request: syncZoomMeetings,
    applyResult: setZoomMeetings,
    clearFailure: providerFailure.actions.clear,
    describeFailure: actionableErrorMessage,
    successTitle: "Meetings synced from Zoom",
    errorMessage: "Meetings could not be synced from Zoom.",
  })

  const load = useCallback(async () => {
    try {
      await Promise.all([loadZoomConnection(), loadZoomMeetings()])
      setLoadError(null)
    } catch (error) {
      setLoadError(getErrorMessage(error, "Meetings could not be loaded."))
    }
  }, [loadZoomConnection, loadZoomMeetings])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  useEffect(() => {
    setSearch(searchQuery)
  }, [searchQuery, setSearch])

  const guardReauthentication = useCallback(() => {
    if (!needsReauth) return false
    toast({
      title: "Zoom needs reconnecting",
      description: "Reconnect Zoom in Settings to resume this action.",
      variant: "error",
    })
    return true
  }, [needsReauth, toast])

  const create = useCallback(async (params: CreateMeetingParams) => {
    if (needsReauth) throw new Error("Reconnect the provider in Settings before creating this item.")
    if (!canCreate) {
      throw new Error("Creating a Zoom meeting requires read and create permission for this workspace.")
    }
    if (!currentWorkspaceId) throw new Error("Select a workspace before creating a meeting")
    const controller = startTask(params.signal)
    if (controller.signal.aborted) return
    try {
      const meeting = await createZoomMeeting(params, currentWorkspaceId)
      syncMeeting(meeting)
      if (controller.signal.aborted) return
      providerFailure.actions.clear()
      toast(meeting.reconciliationWarning
        ? { title: "Meeting scheduled on Zoom", description: meeting.reconciliationWarning, variant: "warning" }
        : { title: "Meeting scheduled", variant: "success" })
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason
      if (error instanceof ProviderCreateOutcomeError) throw error
      const message = actionableErrorMessage(error, "The meeting could not be scheduled.")
      throw new Error(message)
    } finally { finishTask(controller) }
  }, [actionableErrorMessage, canCreate, currentWorkspaceId, needsReauth, startTask, finishTask, providerFailure.actions, syncMeeting, toast])

  const update = useCallback(async (params: CreateMeetingParams) => {
    if (!editingMeeting || needsReauth) throw new Error("Choose an available meeting and reconnect Zoom before saving.")
    const controller = startTask(params.signal)
    if (controller.signal.aborted) return
    try {
      const { meeting, reconciliationWarning } = await updateZoomMeeting(params.originalMeeting ?? editingMeeting, params)
      syncMeeting(meeting)
      if (controller.signal.aborted) return
      providerFailure.actions.clear()
      setEditingMeeting(null)
      if (reconciliationWarning) {
        toast({ title: "Meeting updated on Zoom", description: reconciliationWarning, variant: "warning" })
      } else {
        toast({ title: "Meeting updated", variant: "success" })
      }
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason
      const message = actionableErrorMessage(error, "The meeting could not be updated.")
      throw new Error(message)
    } finally { finishTask(controller) }
  }, [actionableErrorMessage, editingMeeting, needsReauth, startTask, finishTask, providerFailure.actions, syncMeeting, toast])

  const remove = useCallback(async (meeting: ZoomMeeting) => {
    if (guardReauthentication()) return
    try {
      await deleteZoomMeeting(meeting)
      removeMeeting(meeting.id)
      providerFailure.actions.clear()
      toast({ title: "Meeting deleted", variant: "success" })
    } catch (error) {
      toast({ title: "Failed to delete meeting", description: actionableErrorMessage(error, "The meeting could not be deleted."), variant: "error" })
    }
  }, [actionableErrorMessage, guardReauthentication, providerFailure.actions, removeMeeting, toast])

  const sync = useCallback(async () => {
    if (guardReauthentication()) return
    if (!canSync) {
      toast({
        title: "Additional permission required",
        description: "Syncing Zoom meetings requires read, create, update, and delete permission for this workspace.",
        variant: "error",
      })
      return
    }
    await syncResource()
  }, [canSync, guardReauthentication, syncResource, toast])

  function openFilters() {
    setFilterOpen(true)
  }

  function edit(meeting: ZoomMeeting) {
    setEditingMeeting(meeting)
    setModalOpen(true)
  }

  function openSettings() {
    navigate("/account/settings?tab=integrations")
  }

  return {
    state: { modalOpen, editingMeeting, isSyncing, filterOpen, loadError: loadError ?? zoomMeetingsError?.message ?? zoomConnectionError?.message ?? null, syncError },
    actions: { setModalOpen, setFilterOpen, openFilters, edit, create, update, remove, sync, retryLoad: load, openSettings },
    meta: {
      filters,
      isConnected: Boolean(zoomConnection),
      needsReauth,
      providerFailure: providerFailure.state.failure,
      canCreate,
      canSync,
      isLoading: isLoadingZoomMeetings || isLoadingZoomConnection,
      isInitialLoading: isInitialLoadingZoomMeetings || isInitialLoadingZoomConnection,
    },
  }
}
