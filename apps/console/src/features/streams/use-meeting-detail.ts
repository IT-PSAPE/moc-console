import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchZoomMeetingById } from "@/data/fetch-zoom";
import { deleteLocalZoomMeetingRecord, deleteZoomMeeting, updateZoomMeeting, type CreateMeetingParams } from "@/data/mutate-zoom";
import { useCopyFeedback } from "@/hooks/use-copy-feedback";
import { useTaskLifetime } from "@/hooks/use-task-lifetime";
import { useWorkspaceDetail } from "@/hooks/use-workspace-detail";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { useStreams } from "./streams-provider";

export function useMeetingDetail(id: string | undefined) {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const { currentWorkspaceId, role } = useWorkspace();
  const { actions: { syncMeeting, removeMeeting } } = useStreams();
  const detail = useWorkspaceDetail({ resource: "zoom-meetings", fetcher: fetchZoomMeetingById, id, workspaceId: currentWorkspaceId });
  const [editOpen, setEditOpen] = useState(false);
  const { start: startTask, finish: finishTask } = useTaskLifetime(`${currentWorkspaceId}:${id}:${editOpen}`);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [localDeleteOpen, setLocalDeleteOpen] = useState(false);
  const [isRemovingLocal, setIsRemovingLocal] = useState(false);
  const copied = useCopyFeedback<"join" | "pass">();
  const meeting = detail.data;
  const canCleanupLocal = Boolean(
    meeting
    && meeting.recurrenceType === "none"
    && meeting.startTime
    && new Date(meeting.startTime).getTime() + meeting.duration * 60_000 < Date.now(),
  );

  const update = useCallback(async (params: CreateMeetingParams) => {
    if (!meeting) return;
    const controller = startTask(params.signal);
    if (controller.signal.aborted) return;
    try {
      const { meeting: updated, reconciliationWarning } = await updateZoomMeeting(params.originalMeeting ?? meeting, params);
      syncMeeting(updated);
      if (controller.signal.aborted) return;
      if (reconciliationWarning) {
        toast({ title: "Meeting updated on Zoom", description: reconciliationWarning, variant: "warning" });
      } else {
        toast({ title: "Meeting updated", variant: "success" });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = getErrorMessage(error, "The meeting could not be updated.");
      throw new Error(message);
    } finally { finishTask(controller); }
  }, [startTask, finishTask, meeting, syncMeeting, toast]);

  const remove = useCallback(async () => {
    if (!meeting) return;
    setIsDeleting(true);
    try {
      await deleteZoomMeeting(meeting);
      removeMeeting(meeting.id);
      toast({ title: "Meeting deleted", variant: "success" });
      navigate("/streams");
    } catch (error) {
      toast({ title: "Failed to delete meeting", description: getErrorMessage(error, "The meeting could not be deleted."), variant: "error" });
    } finally {
      setIsDeleting(false);
      setDeleteOpen(false);
    }
  }, [meeting, navigate, removeMeeting, toast]);

  const removeLocal = useCallback(async () => {
    if (!meeting) return;
    setIsRemovingLocal(true);
    try {
      await deleteLocalZoomMeetingRecord(meeting.id);
      removeMeeting(meeting.id);
      toast({ title: "Local meeting record removed", variant: "success" });
      navigate("/streams");
    } catch (error) {
      toast({ title: "Failed to remove local meeting record", description: getErrorMessage(error, "The local record could not be removed."), variant: "error" });
    } finally {
      setIsRemovingLocal(false);
      setLocalDeleteOpen(false);
    }
  }, [meeting, navigate, removeMeeting, toast]);

  const copyJoinUrl = useCallback(() => {
    copied.actions.copy(meeting?.joinUrl, "join");
  }, [copied.actions, meeting?.joinUrl]);

  const copyPassword = useCallback(() => {
    copied.actions.copy(meeting?.password, "pass");
  }, [copied.actions, meeting?.password]);

  const state = useMemo(() => ({
    meeting,
    error: detail.error,
    isLoading: detail.isLoading,
    editOpen,
    deleteOpen,
    isDeleting,
    localDeleteOpen,
    isRemovingLocal,
    copiedField: copied.state.copiedField,
  }), [copied.state.copiedField, deleteOpen, detail.error, detail.isLoading, editOpen, isDeleting, isRemovingLocal, localDeleteOpen, meeting]);

  return {
    state,
    actions: {
      setEditOpen,
      setDeleteOpen,
      setLocalDeleteOpen,
      update,
      remove,
      removeLocal,
      retry: detail.retry,
      copyJoinUrl,
      copyPassword,
    },
    meta: {
      canEdit: role?.can_update === true,
      canDelete: role?.can_delete === true,
      canCleanupLocal: role?.can_delete === true && canCleanupLocal,
    },
  };
}
