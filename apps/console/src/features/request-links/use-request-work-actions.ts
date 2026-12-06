import { createStreamPreset } from "@/features/streams/stream-preset"
import { createStream, saveStreamPreset } from "@/data/mutate-streams"
import { createZoomMeeting, type CreateMeetingParams } from "@/data/mutate-zoom"
import { useChecklists } from "@/features/checklists/checklists-provider"
import type { ChecklistRunSubmit } from "@/features/checklists/use-create-checklist-run"
import { useStreams } from "@/features/streams/streams-provider"
import type { StreamFormData } from "@/features/streams/use-stream-form"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useWorkspace } from "@/lib/workspace-context"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import type { Request } from "@moc/types/requests"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { useCallback, useEffect, useState } from "react"
import { canCreateYouTubeStreams } from "@/data/youtube-broadcast-reconciliation"
import { canCreateZoomMeetings } from "@/data/zoom-meeting-reconciliation"
import { CreatedRecordReviewError } from "@/utils/created-record-review-error"

type Options = { request: Request; enabled: boolean; refreshRecords: () => void }

export function useRequestWorkActions({ request, enabled, refreshRecords }: Options) {
  const { role, currentWorkspaceId } = useWorkspace()
  const { toast } = useFeedback()
  const { state: streamState, actions: streamActions } = useStreams()
  const { state: checklistState, actions: { createBlankChecklist, createChecklistInstance, loadChecklists, retryChecklists } } = useChecklists()
  const { loadYouTubeConnection, loadZoomConnection, syncStream, syncMeeting } = streamActions
  const [streamOpen, setStreamOpen] = useState(false)
  const [checklistOpen, setChecklistOpen] = useState(false)
  const { start, finish } = useTaskLifetime(`${currentWorkspaceId}:${request.id}:${enabled}:${streamOpen}`)
  const canCreateYouTube = canCreateYouTubeStreams(role)
  const canCreateZoom = canCreateZoomMeetings(role)
  const youtubeAvailable = canCreateYouTube && streamState.youtubeConnection?.status === "active"
  const zoomAvailable = canCreateZoom && streamState.zoomConnection?.status === "active"

  useEffect(() => {
    if (!enabled) return
    const tasks: Promise<void>[] = []
    if (canCreateYouTube) tasks.push(loadYouTubeConnection())
    if (canCreateZoom) tasks.push(loadZoomConnection())
    void Promise.all(tasks)
  }, [canCreateYouTube, canCreateZoom, enabled, loadYouTubeConnection, loadZoomConnection])

  const createYouTube = useCallback(async (input: StreamFormData) => {
    if (!currentWorkspaceId) throw new Error("Select a workspace before creating a stream")
    if (!youtubeAvailable) throw new Error("Creating a YouTube stream requires an active connection and read, create, and update permission for this workspace.")
    const controller = start(input.signal)
    if (controller.signal.aborted) return
    try {
      const result = await createStream({ ...input, requestId: request.id }, currentWorkspaceId)
      syncStream(result.stream)
      if (controller.signal.aborted) return
      if (input.savePreset) {
        await saveStreamPreset(createStreamPreset(input, result.stream.thumbnailUrl), { workspaceId: currentWorkspaceId, signal: controller.signal }).catch((error: unknown) => {
          if (!controller.signal.aborted) toast({ title: "Stream created; couldn't save preset", description: getErrorMessage(error, "Try saving the preset from Streams."), variant: "warning" })
        })
      }
      if (controller.signal.aborted) return
      refreshRecords()
      const warning = result.reconciliationWarning ?? result.thumbnailError
      toast({ title: "Stream created and linked", description: warning ?? undefined, variant: warning ? "warning" : "success" })
    } finally { finish(controller) }
  }, [currentWorkspaceId, finish, refreshRecords, request.id, start, syncStream, toast, youtubeAvailable])

  const createZoom = useCallback(async (input: CreateMeetingParams) => {
    if (!currentWorkspaceId) throw new Error("Select a workspace before creating a meeting")
    if (!zoomAvailable) throw new Error("Creating a Zoom meeting requires an active connection and read and create permission for this workspace.")
    const controller = start(input.signal)
    if (controller.signal.aborted) return
    try {
      const meeting = await createZoomMeeting({ ...input, requestId: request.id }, currentWorkspaceId)
      syncMeeting(meeting)
      if (controller.signal.aborted) return
      refreshRecords()
      toast(meeting.reconciliationWarning
        ? { title: "Meeting created and linked", description: meeting.reconciliationWarning, variant: "warning" }
        : { title: "Meeting created and linked", variant: "success" })
    } finally { finish(controller) }
  }, [currentWorkspaceId, finish, refreshRecords, request.id, start, syncMeeting, toast, zoomAvailable])

  useEffect(() => {
    if (enabled && checklistOpen) void loadChecklists()
  }, [checklistOpen, enabled, loadChecklists])

  const createChecklist = useCallback(async (input: ChecklistRunSubmit, isCurrent: () => boolean) => {
    if (!role?.can_create) throw new Error("Creating checklists requires create permission.")
    const details = { id: input.id, name: input.name, description: input.description, requestId: request.id }
    const saved = input.kind === "template" ? await createChecklistInstance(input.template, details) : await createBlankChecklist(details)
    if (isCurrent()) refreshRecords()
    if (saved.kind !== "instance" || saved.name !== input.name || saved.description !== input.description || saved.requestId !== request.id) {
      throw new CreatedRecordReviewError("The earlier checklist has different saved details. Review it before starting a new form.", `/checklists/${saved.id}`)
    }
  }, [createBlankChecklist, createChecklistInstance, refreshRecords, request.id, role?.can_create])

  function retryTemplates(): void { void retryChecklists() }
  const openStream = useCallback(() => { setStreamOpen(true) }, [])
  const openChecklist = useCallback(() => { setChecklistOpen(true) }, [])

  return {
    state: { streamOpen, checklistOpen },
    templateSelection: {
      templates: checklistState.checklists.filter((checklist) => checklist.kind === "template"),
      isLoading: checklistState.isInitialLoadingChecklists,
      error: checklistState.checklistsError,
      retry: retryTemplates,
    },
    actions: { setStreamOpen, setChecklistOpen, openStream, openChecklist, createYouTube, createZoom, createChecklist },
    meta: { canCreate: role?.can_create === true, youtubeAvailable, zoomAvailable, canCreateStream: youtubeAvailable || zoomAvailable, youtubePreset: streamState.youtubeConnection?.presets ?? null },
  }
}
