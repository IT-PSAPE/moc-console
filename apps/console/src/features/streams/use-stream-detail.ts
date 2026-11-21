import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteLocalStreamRecord, deleteStream, updateStream } from "@/data/mutate-streams";
import { fetchStreamById } from "@/data/fetch-streams";
import { useTaskLifetime } from "@/hooks/use-task-lifetime";
import { useWorkspaceDetail } from "@/hooks/use-workspace-detail";
import { useCopyFeedback } from "@/hooks/use-copy-feedback";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import type { ThumbnailSource } from "@/data/mutate-streams";
import type { StreamEdit } from "@/data/stream-edit";
import type { Stream } from "@moc/types/streams/stream";
import type { StreamFormData } from "./use-stream-form";
import { useStreamScheduleEdit } from "./use-stream-schedule-edit";
import { useStreams } from "./streams-provider";

export function useStreamDetail(id: string | undefined) {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const { currentWorkspaceId, role } = useWorkspace();
  const { actions: { syncStream, removeStream } } = useStreams();
  const detail = useWorkspaceDetail({ resource: "streams", fetcher: fetchStreamById, id, workspaceId: currentWorkspaceId });
  const [editOpen, setEditOpen] = useState(false);
  const { start: startTask, finish: finishTask } = useTaskLifetime(`${currentWorkspaceId}:${id}:${editOpen}`);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [localDeleteOpen, setLocalDeleteOpen] = useState(false);
  const [isRemovingLocal, setIsRemovingLocal] = useState(false);
  const copied = useCopyFeedback<"url" | "key" | "ingestion">();
  const stream = detail.data;
  const canCleanupLocal = Boolean(
    stream
    && (stream.streamStatus === "complete"
      || stream.actualEndTime
      || (stream.scheduledStartTime && new Date(stream.scheduledStartTime).getTime() < Date.now())),
  );

  const applyUpdate = useCallback(async (original: Stream, fields: Partial<StreamEdit>, thumbnail: ThumbnailSource | undefined, signal?: AbortSignal) => {
    const controller = startTask(signal);
    if (controller.signal.aborted) return;
    try {
      const { stream: updated, thumbnailError, reconciliationWarning } = await updateStream(original, fields, thumbnail);
      syncStream(updated);
      if (controller.signal.aborted) return;
      if (reconciliationWarning) {
        toast({ title: "Stream updated on YouTube", description: reconciliationWarning, variant: "warning" });
      } else {
        toast(thumbnailError
          ? { title: "Stream updated, but the thumbnail wasn't applied", description: thumbnailError, variant: "warning" }
          : { title: "Stream updated", variant: "success" });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = getErrorMessage(error, "The stream could not be updated.");
      throw new Error(message);
    } finally { finishTask(controller); }
  }, [startTask, finishTask, syncStream, toast]);

  const update = useCallback(async (params: StreamFormData) => {
    if (!stream) return;
    const { thumbnail, originalStream, ...fields } = params;
    await applyUpdate(originalStream ?? stream, fields, thumbnail, params.signal);
  }, [applyUpdate, stream]);

  const updateTitle = useCallback(async (title: string) => {
    if (stream) await applyUpdate(stream, { title }, undefined);
  }, [applyUpdate, stream]);

  const saveSchedule = useCallback(async (scheduledStartTime: string | null) => {
    if (stream) await applyUpdate(stream, { scheduledStartTime }, undefined);
  }, [applyUpdate, stream]);
  const schedule = useStreamScheduleEdit({ stream, save: saveSchedule });

  const remove = useCallback(async () => {
    if (!stream) return;
    setIsDeleting(true);
    try {
      await deleteStream(stream);
      removeStream(stream.id);
      toast({ title: "Stream deleted", variant: "success" });
      navigate("/streams");
    } catch (error) {
      toast({ title: "Failed to delete stream", description: getErrorMessage(error, "The stream could not be deleted."), variant: "error" });
    } finally {
      setIsDeleting(false);
      setDeleteOpen(false);
    }
  }, [navigate, removeStream, stream, toast]);

  const removeLocal = useCallback(async () => {
    if (!stream) return;
    setIsRemovingLocal(true);
    try {
      await deleteLocalStreamRecord(stream.id);
      removeStream(stream.id);
      toast({ title: "Local stream record removed", variant: "success" });
      navigate("/streams");
    } catch (error) {
      toast({ title: "Failed to remove local stream record", description: getErrorMessage(error, "The local record could not be removed."), variant: "error" });
    } finally {
      setIsRemovingLocal(false);
      setLocalDeleteOpen(false);
    }
  }, [navigate, removeStream, stream, toast]);

  const copyStreamUrl = useCallback(() => {
    copied.actions.copy(stream?.streamUrl, "url");
  }, [copied.actions, stream?.streamUrl]);

  const copyStreamKey = useCallback(() => {
    copied.actions.copy(stream?.streamKey, "key");
  }, [copied.actions, stream?.streamKey]);

  const copyIngestionUrl = useCallback(() => {
    copied.actions.copy(stream?.ingestionUrl, "ingestion");
  }, [copied.actions, stream?.ingestionUrl]);

  const state = useMemo(() => ({
    stream,
    error: detail.error,
    isLoading: detail.isLoading,
    editOpen,
    deleteOpen,
    isDeleting,
    localDeleteOpen,
    isRemovingLocal,
    copiedField: copied.state.copiedField,
  }), [copied.state.copiedField, deleteOpen, detail.error, detail.isLoading, editOpen, isDeleting, isRemovingLocal, localDeleteOpen, stream]);

  return {
    state,
    schedule,
    actions: {
      setEditOpen,
      setDeleteOpen,
      setLocalDeleteOpen,
      update,
      updateTitle,
      remove,
      removeLocal,
      retry: detail.retry,
      copyStreamUrl,
      copyStreamKey,
      copyIngestionUrl,
    },
    meta: {
      canEdit: role?.can_update === true,
      canDelete: role?.can_delete === true,
      canViewStreamKey: role?.can_create === true,
      canCleanupLocal: role?.can_delete === true && canCleanupLocal,
    },
  };
}
