import { useNavigate } from "react-router-dom";
import { useWorkspace } from "@/lib/workspace-context";
import { routes } from "@/screens/console-routes";
import type { Stream } from "@moc/types/streams/stream";
import { useProviderRecordDeleteConfirmation } from "./use-provider-record-delete-confirmation";

export function useStreamDetailDrawer(stream: Stream | null, onClose: () => void, onEdit?: (stream: Stream) => void, onDelete?: (stream: Stream) => Promise<void> | void) {
  const { role } = useWorkspace();
  const navigate = useNavigate();
  const deletion = useProviderRecordDeleteConfirmation({ record: stream, onDelete });

  function close() { onClose(); }
  function openFullPage() {
    if (!stream) return;
    close();
    navigate(`/${routes.streamDetail.replace(":id", stream.id)}`);
  }
  function edit() { if (stream) onEdit?.(stream); }

  return {
    state: { deleteOpen: deletion.state.isOpen, isDeleting: deletion.state.isDeleting },
    actions: { close, edit, openFullPage, requestDelete: deletion.actions.requestDelete, confirmDelete: deletion.actions.confirmDelete, setDeleteOpen: deletion.actions.setOpen },
    meta: { canDelete: role?.can_delete === true, canEdit: role?.can_update === true, canViewStreamKey: role?.can_create === true },
  };
}
