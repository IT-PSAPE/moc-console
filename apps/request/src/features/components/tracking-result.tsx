import { Badge } from '@moc/ui/components/display/badge'
import { MetaRow } from '@moc/ui/components/display/meta-row'
import { Divider } from '@moc/ui/components/display/divider'
import { Label, Paragraph, Title } from '@moc/ui/components/display/text'
import { Hash as Hashtag, Cube as Box, User, Calendar, FlagCheckered as WhiteFlag, Tag as LabelIcon, CalendarCheck, Building, Repeat, Target } from '@moc/ui/icons'
import { formatVenueRecurrenceEndLabel, formatVenueRecurrenceLabel, venueBookingPublicPhaseLabel, venueBookingPhaseColor } from '@moc/types/venues'
import type { VenueBookingPhase } from '@moc/types/venues'
import { STATUS_LABELS, STATUS_COLORS } from '../constants'
import { formatDate, formatDateTime } from '@moc/utils/date-format'
import type { TrackingResult as TrackingResultType } from '@/types/tracking'
import type { TrackingBookingItem } from '@/types/booking'
import { RequestedEquipmentSummary } from './requested-equipment-summary'
import { RequestDetailsSummary } from './request-details-summary'

const trackingTypeLabels: Record<TrackingResultType['type'], string> = {
  request: 'Request',
  booking: 'Equipment request',
  venue_booking: 'Venue booking',
}

export function TrackingResult({ data }: { data: TrackingResultType }) {
  const isRequest = data.type === 'request'
  const isBooking = data.type === 'booking'
  const isVenueBooking = data.type === 'venue_booking'
  const recurrenceEndLabel = isVenueBooking ? formatVenueRecurrenceEndLabel(data.recurrence) : null
  const allocatedEquipment = isBooking ? data.items ?? [] : []

  function renderAllocatedItem(item: TrackingBookingItem, index: number) {
    return (
      <div key={item.id}>
        {index > 0 && <Divider className="my-3" />}
        <div className="flex min-w-0 items-center gap-2">
          <Box className="size-4 shrink-0 text-tertiary" />
          <Paragraph.sm className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item.equipmentName}</Paragraph.sm>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 sequence [overflow-wrap:anywhere]">
      <section className="flex flex-col gap-3">
        <Label.xs className="text-tertiary uppercase tracking-wider">{trackingTypeLabels[data.type]}</Label.xs>
        {data.title && <Title.h5 className="min-w-0 [overflow-wrap:anywhere]">{data.title}</Title.h5>}
        <div className="flex flex-col gap-3 sequence">
          <MetaRow icon={<Hashtag />} label="Tracking code">
            <span className="font-mono">{data.trackingCode}</span>
          </MetaRow>

          {isRequest && (
            <>
              {data.status && (
                <MetaRow icon={<WhiteFlag />} label="Status">
                  <Badge label={STATUS_LABELS[data.status] ?? data.status} color={STATUS_COLORS[data.status] ?? 'gray'} />
                </MetaRow>
              )}
              <MetaRow icon={<User />} label="Requested by">{data.requestedBy}</MetaRow>
              {data.category && (
                <MetaRow icon={<LabelIcon />} label="Category">
                  <Badge label={data.categoryName} color="blue" variant="outline" className="max-w-full" />
                </MetaRow>
              )}
              {data.dueDate && (
                <MetaRow icon={<Calendar />} label="Due date">{formatDateTime(data.dueDate)}</MetaRow>
              )}
            </>
          )}

          {isBooking && (
            <>
              {data.status && (
                <MetaRow icon={<WhiteFlag />} label="Status">
                  <Badge label={STATUS_LABELS[data.status] ?? data.status} color={STATUS_COLORS[data.status] ?? 'gray'} />
                </MetaRow>
              )}
              <MetaRow icon={<User />} label="Requested by">{data.bookedBy}</MetaRow>
              {data.checkedOutAt && (
                <MetaRow icon={<Calendar />} label="Checkout">{formatDateTime(data.checkedOutAt)}</MetaRow>
              )}
              {data.expectedReturnAt && (
                <MetaRow icon={<CalendarCheck />} label="Expected return">{formatDateTime(data.expectedReturnAt)}</MetaRow>
              )}
              {data.returnedAt && (
                <MetaRow icon={<CalendarCheck />} label="Returned">{formatDateTime(data.returnedAt)}</MetaRow>
              )}
            </>
          )}

          {isVenueBooking && (
            <>
              {data.status && (
                <MetaRow icon={<WhiteFlag />} label="Status">
                  <Badge label={venueBookingPublicPhaseLabel[data.status as VenueBookingPhase] ?? data.status} color={venueBookingPhaseColor[data.status as VenueBookingPhase] ?? 'gray'} />
                </MetaRow>
              )}
              <MetaRow icon={<User />} label="Requested by">{data.requestedBy}</MetaRow>
              {data.venueName && (
                <MetaRow icon={<Building />} label="Venue">
                  {data.venueName}{data.venueDescription ? ` · ${data.venueDescription}` : ''}
                </MetaRow>
              )}
              <MetaRow icon={<Target />} label="Event">{data.eventName ?? data.eventOther ?? data.title}</MetaRow>
              {data.startsAt && (
                <MetaRow icon={<Calendar />} label="Starts">{formatDateTime(data.startsAt, { timeZone: data.timeZone, showZone: true })}</MetaRow>
              )}
              {data.endsAt && (
                <MetaRow icon={<CalendarCheck />} label="Ends">{formatDateTime(data.endsAt, { timeZone: data.timeZone, showZone: true })}</MetaRow>
              )}
              <MetaRow icon={<Repeat />} label="Repeats">
                <div className="flex flex-col">
                  <Paragraph.sm>{formatVenueRecurrenceLabel(data.recurrence)}</Paragraph.sm>
                  {recurrenceEndLabel && <Paragraph.xs className="text-tertiary">{data.occurrences.length} occurrences · {recurrenceEndLabel}</Paragraph.xs>}
                </div>
              </MetaRow>
            </>
          )}

          <MetaRow icon={<Calendar />} label="Submitted">{formatDate(data.createdAt)}</MetaRow>
        </div>
      </section>

      {isRequest && (
        <>
          <Divider />
          <RequestDetailsSummary {...data} />
        </>
      )}

      {isBooking && Boolean(data.requestedEquipment?.length || data.otherEquipment) && (
        <>
          <Divider />
          <RequestedEquipmentSummary requestedEquipment={data.requestedEquipment} requestedEquipmentQuantities={data.requestedEquipmentQuantities} otherEquipment={data.otherEquipment} />
        </>
      )}
      {isBooking && (
        <>
          <Divider />
          <section className="flex flex-col gap-3">
            <Label.xs className="text-tertiary uppercase tracking-wider">Allocated equipment ({allocatedEquipment.length})</Label.xs>
            {allocatedEquipment.length > 0 ? (
              <div className="flex flex-col">{allocatedEquipment.map(renderAllocatedItem)}</div>
            ) : (
              <Paragraph.sm className="text-secondary">{data.status === 'booked' ? 'The equipment team has yet to allocate items.' : 'No equipment was allocated.'}</Paragraph.sm>
            )}
          </section>
        </>
      )}
    </div>
  )
}
