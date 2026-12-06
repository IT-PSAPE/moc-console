import { useState, type ChangeEvent } from "react";
import { Alert } from "@moc/ui/components/feedback/alert";
import { Notification } from "@moc/ui/components/feedback/notification";
import { Button } from "@moc/ui/components/controls/button";
import { Label } from "@moc/ui/components/display/text";
import { TextArea } from "@moc/ui/components/form/text-area";
import { Modal } from "@moc/ui/components/overlays/modal";

type VenueBookingCancelModalProps = {
    open: boolean;
    onCancel: () => void;
    onConfirm: (reason: string) => void;
    isCancelling?: boolean;
    needsRefresh: boolean;
    error?: { title: string; description: string } | null;
};

export function VenueBookingCancelModal({ open, onCancel, onConfirm, isCancelling = false, needsRefresh, error }: VenueBookingCancelModalProps) {
    const [reason, setReason] = useState("");
    const [wasOpen, setWasOpen] = useState(open);

    // Adjusting state during render (not in an effect) so the reason clears
    // the moment the modal closes, without a render-then-cascade round trip.
    if (open !== wasOpen) {
        setWasOpen(open);
        if (!open) setReason("");
    }

    function handleOpenChange(nextOpen: boolean) {
        if (!nextOpen && !isCancelling) onCancel();
    }

    function handleReasonChange(event: ChangeEvent<HTMLTextAreaElement>) {
        if (!isCancelling) setReason(event.target.value);
    }

    function handleConfirm() {
        onConfirm(reason.trim());
    }

    const canSubmit = (needsRefresh || reason.trim().length > 0) && !isCancelling;
    const confirmLabel = needsRefresh ? "Refresh details" : "Cancel booking";
    const pendingLabel = needsRefresh ? "Refreshing…" : "Cancelling…";

    return (
        <Modal open={open} onOpenChange={handleOpenChange}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.Panel>
                {open && error && !needsRefresh ? <Notification title={error.title} description={error.description} variant="error" /> : null}
                        <Modal.Header><Label.md>Cancel booking?</Label.md></Modal.Header>
                        <Modal.Content>
                            <TextArea
                                aria-label="Cancellation reason"
                                autoComplete="off"
                                name="cancel-reason"
                                rows={4}
                                placeholder="Why is this booking being cancelled?"
                                disabled={isCancelling || needsRefresh}
                                value={reason}
                                onChange={handleReasonChange}
                            />
                        </Modal.Content>
                        <Modal.Footer feedback={error && needsRefresh ? <Alert {...error} variant="error" /> : undefined}>
                            <Button variant="secondary" onClick={onCancel} disabled={isCancelling}>Keep booking</Button>
                            <Button variant={needsRefresh ? "secondary" : "danger"} onClick={handleConfirm} disabled={!canSubmit}>{isCancelling ? pendingLabel : confirmLabel}</Button>
                        </Modal.Footer>
                    </Modal.Panel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    );
}
