import { MetaRow } from '@moc/ui/components/display/meta-row'
import { Label } from '@moc/ui/components/display/text'
import { User, Target as Archery, Building, Calendar, Repeat } from '@moc/ui/icons'
import { formatVenueRecurrenceEndLabel, formatVenueRecurrenceLabel } from '@moc/types/venues'
import { formatDateTime } from '@moc/utils/date-format'
import type { VenueBookingFormData } from '@/types/venue-booking'
import type { VenueBookingWindow } from '@/features/hooks/use-venue-booking-form'

type VenueBookingReviewProps = {
  data: VenueBookingFormData
  venueName: string
  eventLabel: string
  bookingWindow: VenueBookingWindow | null
  timeZone: string | null
}

export function VenueBookingReview({ data, venueName, eventLabel, bookingWindow, timeZone }: VenueBookingReviewProps) {
  const recurrenceEndLabel = formatVenueRecurrenceEndLabel(data.recurrence)

  return (
    <div className="flex min-w-0 flex-col gap-4 [overflow-wrap:anywhere]">
      <section className="flex flex-col gap-3">
        <Label.xs className="text-tertiary uppercase tracking-wider">Booking summary</Label.xs>
        <div className="flex flex-col gap-3">
          <MetaRow icon={<User />} label="Requested by">{data.requestedBy}</MetaRow>
          <MetaRow icon={<Building />} label="Venue">{venueName}</MetaRow>
          <MetaRow icon={<Archery />} label="Event">{eventLabel}</MetaRow>
          {bookingWindow && (
            <>
              <MetaRow icon={<Calendar />} label="Starts">{formatDateTime(bookingWindow.startsAt, { timeZone: timeZone ?? undefined, showZone: Boolean(timeZone) })}</MetaRow>
              <MetaRow icon={<Calendar />} label="Ends">{formatDateTime(bookingWindow.endsAt, { timeZone: timeZone ?? undefined, showZone: Boolean(timeZone) })}</MetaRow>
            </>
          )}
          <MetaRow icon={<Repeat />} label="Repeats">
            <div className="flex flex-col">
              {formatVenueRecurrenceLabel(data.recurrence)}
              {recurrenceEndLabel && <Label.xs className="text-tertiary">{recurrenceEndLabel}</Label.xs>}
            </div>
          </MetaRow>
        </div>
      </section>
    </div>
  )
}
