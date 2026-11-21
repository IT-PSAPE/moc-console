import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { Label } from "@moc/ui/components/display/text"
import { Modal } from "@moc/ui/components/overlays/modal"
import type { BroadcastUploadSubmit } from "./broadcast-editor-types"
import { BroadcastUploadForm } from "./broadcast-upload-form"
import { useBroadcastUpload } from "./use-broadcast-upload"

type BroadcastUploadModalProps = { broadcast: Broadcast; disabled?: boolean; onOpenChange: (open: boolean) => void; onSubmit: (params: BroadcastUploadSubmit) => Promise<void>; open: boolean }

export function BroadcastUploadModal({ broadcast, disabled, onOpenChange, onSubmit, open }: BroadcastUploadModalProps) {
  const editor = useBroadcastUpload({ broadcast, disabled, onOpenChange, onSubmit, open })

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) editor.actions.cancel()
  }

  return (
    <Modal open={open} onOpenChange={handleOpenChange} closeOnBackdropClick={false} closeOnEscape={false}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.FullScreenPanel className="w-full !max-w-lg landscape:!max-w-none">
            <Modal.Header>
              <Label.md>Upload files</Label.md>
            </Modal.Header>
            <BroadcastUploadForm kind={broadcast.kind} editor={editor} />
          </Modal.FullScreenPanel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  )
}
