import { Modal } from "@moc/ui/components/overlays/modal";
import type { Stream } from "@moc/types/streams/stream";
import { StreamForm } from "./stream-form";
import type { StreamFormData } from "./use-stream-form";

type EditStreamModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (params: StreamFormData) => Promise<void> | void;
  stream: Stream;
};

export function EditStreamModal({ open, onOpenChange, onSubmit, stream }: EditStreamModalProps) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} closeOnBackdropClick={false}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.Panel className="max-w-lg">
            <Modal.Header>
              Edit stream
            </Modal.Header>
            <StreamForm open={open} onOpenChange={onOpenChange} onSubmit={onSubmit} stream={stream} />
          </Modal.Panel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  );
}
