import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { BookingScanModal } from "./booking-scan-modal";
import type { useBookingEditor } from "./use-booking-editor";

/** The delete and review questions and the scanner that belong to a booking's editor. */
export function BookingDialogs({ editor }: { editor: ReturnType<typeof useBookingEditor> }) {
  const { state, actions, meta } = editor.collection;

  return (
    <>
      <ConfirmationDialog {...editor.deleteDialog} />
      <ConfirmationDialog {...editor.reviewDialog} />
      <BookingScanModal
        open={state.isOpen}
        isStarting={state.isStarting}
        isSupported={state.isSupported}
        error={state.error}
        scannedCount={state.scannedCount}
        totalCount={state.totalCount}
        manualCode={state.manualCode}
        checkOut={editor.scanCheckOut}
        onClose={actions.closeScanner}
        onManualCodeChange={actions.setManualCode}
        onManualCodeSubmit={actions.submitManualCode}
        videoRef={meta.videoRef}
      />
    </>
  );
}
