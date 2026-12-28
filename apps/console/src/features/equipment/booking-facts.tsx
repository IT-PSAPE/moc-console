import { RequestLinkField } from "@/features/request-links/request-link-field";
import { MetaRow } from "@moc/ui/components/display/meta-row";
import { Paragraph } from "@moc/ui/components/display/text";
import { Input } from "@moc/ui/components/form/input";
import { ArrowsClockwise as Refresh, Clock, User } from "@moc/ui/icons";
import { BookingScheduleFields } from "./booking-schedule-fields";
import { BookingStatusSelect } from "./booking-status-select";
import type { useBookingEditor } from "./use-booking-editor";

/** The booking's editable details, one row each, for its side panel and its page. */
export function BookingFacts({ editor }: { editor: ReturnType<typeof useBookingEditor> }) {
  const { draft } = editor.store.state;
  const isReadOnly = !editor.meta.canEdit;

  return (
    <>
      <MetaRow icon={<Refresh />} label="Status">
        <BookingStatusSelect status={draft.status} onSelectStatus={editor.actions.selectStatus} disabled={isReadOnly} disableCheckout={editor.state.disableCheckoutStatus} />
      </MetaRow>
      <MetaRow icon={<User />} label="Booked by">
        <Input aria-label="Booked by" name="booked-by" autoComplete="name" type="text" disabled={isReadOnly} value={draft.bookedBy} onChange={editor.actions.changeBookedBy} style="ghost" />
      </MetaRow>
      <BookingScheduleFields schedule={editor.state.schedule} disabled={isReadOnly} />
      <MetaRow icon={<Clock />} label="Duration"><Paragraph.sm>{draft.duration}</Paragraph.sm></MetaRow>
      <RequestLinkField kind="booking" id={draft.id} />
    </>
  );
}
