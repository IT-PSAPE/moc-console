import { useNavigate } from "react-router-dom";
import { useCopyFeedback } from "@/hooks/use-copy-feedback";
import { useWorkspace } from "@/lib/workspace-context";
import { routes } from "@/screens/console-routes";
import type { Stream } from "@moc/types/streams/stream";
import { useProviderRecordDeleteConfirmation } from "./use-provider-record-delete-confirmation";

type DrawerField = "url" | "key" | "ingestion";

export function useStreamDetailDrawer(stream: Stream | null, onClose: () => void, onEdit?: (stream: Stream) => void, onDelete?: (stream: Stream) => Promise<void> | void) {
  const { role } = useWorkspace();
  const navigate = useNavigate();
  const copied = useCopyFeedback<DrawerField>();
  const deletion = useProviderRecordDeleteConfirmation({ record: stream, onDelete });

  function close() { onClose(); }
  function openFullPage() {
    if (!stream) return;
    close();
    navigate(`/${routes.streamDetail.replace(":id", stream.id)}`);
  }
  function edit() { if (stream) onEdit?.(stream); }
  function copyUrl() { copied.actions.copy(stream?.streamUrl, "url"); }
  function copyKey() { copied.actions.copy(stream?.streamKey, "key"); }
  function copyIngestionUrl() { copied.actions.copy(stream?.ingestionUrl, "ingestion"); }

  return {
    state: { ...copied.state, deleteOpen: deletion.state.isOpen, isDeleting: deletion.state.isDeleting },
    actions: { close, copyIngestionUrl, copyKey, copyUrl, edit, openFullPage, requestDelete: deletion.actions.requestDelete, confirmDelete: deletion.actions.confirmDelete, setDeleteOpen: deletion.actions.setOpen },
    meta: { canDelete: role?.can_delete === true, canEdit: role?.can_update === true, canViewStreamKey: role?.can_create === true },
  };
}
