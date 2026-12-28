import { Modal } from "@moc/ui/components/overlays/modal"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import type { CreateMeetingParams } from "@/data/mutate-zoom"
import { MeetingForm } from "./meeting-form"

type EditMeetingModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (params: CreateMeetingParams) => Promise<void> | void
  meeting: ZoomMeeting
}

export function EditMeetingModal({ open, onOpenChange, onSubmit, meeting }: EditMeetingModalProps) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} closeOnBackdropClick={false}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.Panel className="max-w-lg">
            <Modal.Header>
              Edit meeting
            </Modal.Header>
            <MeetingForm open={open} onOpenChange={onOpenChange} onSubmit={onSubmit} meeting={meeting} />
          </Modal.Panel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  )
}
