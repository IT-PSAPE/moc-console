import type { Broadcast } from "@moc/types/broadcast/broadcast"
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
    <Modal open={open} onOpenChange={handleOpenChange} closeOnBackdropClick={false}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.Panel className="max-w-lg">
            <Modal.Header>
              Upload files
            </Modal.Header>
            <BroadcastUploadForm kind={broadcast.kind} editor={editor} />
          </Modal.Panel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  )
}
