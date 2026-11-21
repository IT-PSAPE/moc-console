import { Building, Calendar, Circle as OnePointCircle, Clock, ClockCounterClockwise as ClockRotateRight, MapPin, Repeat, Target as Archery, Hash as Hashtag, User } from '@moc/ui/icons';
import { Badge } from "@moc/ui/components/display/badge";
import { MetaRow } from "@moc/ui/components/display/meta-row";
import { Paragraph } from "@moc/ui/components/display/text";
import type { VenueBooking } from "@moc/types/venues";
import { deriveVenueBookingSeriesPhase, formatVenueRecurrenceEndLabel, formatVenueRecurrenceLabel, isOtherVenueBookingEvent, venueBookingEventLabel, venueBookingPhaseColor, venueBookingPhaseLabel } from "@moc/types/venues";
import { formatDateTime } from "@moc/utils/date-format";
import { formatDateTimeRange } from "@moc/utils/date-format-range";

export function VenueBookingMetaFields({ booking, at }: { booking: VenueBooking; at: Date }) {
  const phase = deriveVenueBookingSeriesPhase(booking.status, booking.occurrences, at, booking);
  const recurrenceEndLabel = formatVenueRecurrenceEndLabel(booking.recurrence);

  return (
    <div className="space-y-3">
      <MetaRow icon={<OnePointCircle />} label="Status"><Badge label={venueBookingPhaseLabel[phase]} color={venueBookingPhaseColor[phase]} /></MetaRow>
      <MetaRow icon={<Building />} label="Venue"><Paragraph.sm>{booking.venueName}</Paragraph.sm></MetaRow>
      {booking.venueDescription && <MetaRow icon={<MapPin />} label="Description"><Paragraph.sm>{booking.venueDescription}</Paragraph.sm></MetaRow>}
      <MetaRow icon={<Archery />} label="Event">
        <div className="flex min-w-0 items-center gap-2">
          <Paragraph.sm>{venueBookingEventLabel(booking)}</Paragraph.sm>
          {/* The submitter described this one themselves rather than picking
              from the workspace list, which is worth knowing at a glance. */}
          {isOtherVenueBookingEvent(booking) && <Badge label="Other" color="gray" variant="outline" />}
        </div>
      </MetaRow>
      <MetaRow icon={<Calendar />} label="Booked for">
        <Paragraph.sm>{formatDateTimeRange(booking.startsAt, booking.endsAt)}</Paragraph.sm>
      </MetaRow>
      <MetaRow icon={<Repeat />} label="Repeats">
        <div className="flex flex-col">
          <Paragraph.sm>{formatVenueRecurrenceLabel(booking.recurrence)}</Paragraph.sm>
          {recurrenceEndLabel && <Paragraph.xs className="text-tertiary">{booking.occurrences.length} occurrences · {recurrenceEndLabel}</Paragraph.xs>}
        </div>
      </MetaRow>
      <MetaRow icon={<Hashtag />} label="Tracking code"><Paragraph.sm>{booking.trackingCode}</Paragraph.sm></MetaRow>
      <MetaRow icon={<User />} label="Requested by"><Paragraph.sm>{booking.requestedBy}</Paragraph.sm></MetaRow>
      <MetaRow icon={<Clock />} label="Created"><Paragraph.sm>{formatDateTime(booking.createdAt)}</Paragraph.sm></MetaRow>
      <MetaRow icon={<ClockRotateRight />} label="Last updated"><Paragraph.sm>{formatDateTime(booking.updatedAt)}</Paragraph.sm></MetaRow>
    </div>
  );
}
