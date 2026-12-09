import { Modal } from "@moc/ui/components/overlays/modal"
import { Label } from "@moc/ui/components/display/text"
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
          <Modal.FullScreenPanel className="w-full max-w-lg landscape:!max-w-none">
            <Modal.Header>
              <Label.md>Edit meeting</Label.md>
            </Modal.Header>
            <MeetingForm open={open} onOpenChange={onOpenChange} onSubmit={onSubmit} meeting={meeting} />
          </Modal.FullScreenPanel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  )
}
