import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";

type VenueBookingRejectModalProps = {
    open: boolean;
    isRejecting: boolean;
    needsRefresh: boolean;
    error?: { title: string; description: string } | null;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
};

export function VenueBookingRejectModal({ open, isRejecting, needsRefresh, onOpenChange, onConfirm, error }: VenueBookingRejectModalProps) {
    return (
        <ConfirmationDialog
            open={open}
            onOpenChange={onOpenChange}
            title="Reject booking?"
            description="This tells the requester their venue booking was not approved and releases its slot."
            confirmLabel={needsRefresh ? "Refresh details" : "Reject booking"}
            confirmVariant={needsRefresh ? "secondary" : "danger"}
            isConfirming={isRejecting}
            errorText={error?.description}
            onConfirm={onConfirm}
        />
    );
}
