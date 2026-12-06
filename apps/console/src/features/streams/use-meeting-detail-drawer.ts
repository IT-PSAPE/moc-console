import { useNavigate } from "react-router-dom";
import { useCopyFeedback } from "@/hooks/use-copy-feedback";
import { useWorkspace } from "@/lib/workspace-context";
import { routes } from "@/screens/console-routes";
import type { ZoomMeeting } from "@moc/types/streams/zoom";
import { useProviderRecordDeleteConfirmation } from "./use-provider-record-delete-confirmation";

type DrawerField = "join" | "pass";

export function useMeetingDetailDrawer(meeting: ZoomMeeting | null, onClose: () => void, onEdit?: (meeting: ZoomMeeting) => void, onDelete?: (meeting: ZoomMeeting) => Promise<void> | void) {
  const { role } = useWorkspace();
  const navigate = useNavigate();
  const copied = useCopyFeedback<DrawerField>();
  const deletion = useProviderRecordDeleteConfirmation({ record: meeting, onDelete });

  function close() { onClose(); }
  function openFullPage() {
    if (!meeting) return;
    close();
    navigate(`/${routes.meetingDetail.replace(":id", meeting.id)}`);
  }
  function edit() { if (meeting) onEdit?.(meeting); }
  function copyJoinUrl() { copied.actions.copy(meeting?.joinUrl, "join"); }
  function copyPassword() { copied.actions.copy(meeting?.password, "pass"); }

  return {
    state: { ...copied.state, deleteOpen: deletion.state.isOpen, isDeleting: deletion.state.isDeleting },
    actions: { close, copyJoinUrl, copyPassword, edit, openFullPage, requestDelete: deletion.actions.requestDelete, confirmDelete: deletion.actions.confirmDelete, setDeleteOpen: deletion.actions.setOpen },
    meta: { canDelete: role?.can_delete === true, canEdit: role?.can_update === true },
  };
}
