import { Modal } from "@moc/ui/components/overlays/modal"
import type { BroadcastFormSubmit } from "./broadcast-editor-types"
import { BroadcastForm } from "./broadcast-form"

type BroadcastModalProps = {
  onOpenChange: (open: boolean) => void
  onSubmit: (params: BroadcastFormSubmit) => Promise<void>
  open: boolean
}

export function BroadcastModal({ onOpenChange, onSubmit, open }: BroadcastModalProps) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} closeOnBackdropClick={false}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.Panel className="max-w-lg">
            <Modal.Header>
              New broadcast
            </Modal.Header>
            <BroadcastForm open={open} onOpenChange={onOpenChange} onSubmit={onSubmit} />
          </Modal.Panel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  )
}
