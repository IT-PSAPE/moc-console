import { Input } from '@moc/ui/components/form/input'
import { Select } from '@moc/ui/components/form/select'
import { FormField } from '@moc/ui/components/form/form-field'
import { DateSlotPicker } from '@moc/ui/components/form/date-slot-picker'
import { Alert } from '@moc/ui/components/feedback/alert'
import { Button } from '@moc/ui/components/controls/button'
import { VENUE_EVENT_OTHER_ID } from '@moc/types/venues'
import { CalendarX as CalendarXmark } from '@moc/ui/icons'
import { Paragraph } from '@moc/ui/components/display/text'
import { FieldError } from '@/features/components/field-error'
import { VenueRecurrenceFields } from '@/features/components/venue-recurrence-fields'
import type { VenueRecurrenceAction } from '@/features/venue-recurrence'
import { isPastCalendarDay, parseCalendarDateKey } from '@/lib/utils'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'
import type { VenueBookingFormData, VenueBookingTextField } from '@/types/venue-booking'
import type { VenueSlotOption } from '@/features/venue-slots'
import type { PublicVenue, PublicVenueEvent } from '@moc/types/venues'
import type { ChangeEvent } from 'react'

type VenueBookingDetailsProps = {
  data: VenueBookingFormData
  venues: PublicVenue[]
  events: PublicVenueEvent[]
  listsLoading: boolean
  listsError: string | null
  onRetryLists: () => void
  slots: VenueSlotOption[]
  selectedSlotIds: string[]
  slotsLoading: boolean
  slotsError: string | null
  onRetrySlots: () => void
  timeZone?: string
  today: Date
  onChange: (field: VenueBookingTextField, value: string) => void
  onVenueChange: (venueId: string) => void
  onEventChange: (eventId: string) => void
  onDateChange: (date: Date) => void
  onSlotsChange: (slotStarts: string[]) => void
  onRecurrenceChange: (action: VenueRecurrenceAction) => void
  errors: StepValidationErrors
}

export function VenueBookingDetails({ data, venues, events, listsLoading, listsError, onRetryLists, slots, selectedSlotIds, slotsLoading, slotsError, onRetrySlots, timeZone, today, onChange, onVenueChange, onEventChange, onDateChange, onSlotsChange, onRecurrenceChange, errors }: VenueBookingDetailsProps) {
  const selectedDate = parseCalendarDateKey(data.bookingDate)
  const isOtherEvent = data.eventId === VENUE_EVENT_OTHER_ID
  // The date is pre-set to today, so the venue is the only thing standing
  // between arriving on this step and seeing times.
  const hasVenueAndDate = Boolean(data.venueId && data.bookingDate)

  const hasSlots = !slotsLoading && hasVenueAndDate && slots.length > 0

  const eventItems = [
    ...events.map((event) => ({ label: event.name, value: event.id })),
    { label: 'Other', value: VENUE_EVENT_OTHER_ID },
  ]

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.target.name as VenueBookingTextField, event.target.value)
  }

  function handleVenueChange(value: string | null) {
    onVenueChange(value ?? '')
  }

  function handleEventChange(value: string | null) {
    onEventChange(value ?? '')
  }

  function renderVenueOption(venue: PublicVenue) {
    return <Select.Item key={venue.id} value={venue.id} description={venue.description}>{venue.name}</Select.Item>
  }

  function renderEventOption(event: PublicVenueEvent) {
    return <Select.Item key={event.id} value={event.id} description={event.description}>{event.name}</Select.Item>
  }

  function renderSlot(slot: VenueSlotOption) {
    return <DateSlotPicker.Slot key={slot.id} id={slot.id} label={slot.label} available={slot.available} />
  }

  function isDateDisabled(date: Date): boolean {
    return isPastCalendarDay(date, timeZone)
  }

  return (
    <div className="flex flex-col gap-4">
      <FormField label="Requested by" htmlFor="requested-by" required>
        <Input id="requested-by" aria-label="Requested by" aria-invalid={Boolean(errors['requested-by']) || undefined} aria-describedby={errors['requested-by'] ? 'requested-by-error' : undefined} name="requestedBy" autoComplete="name" placeholder="Who is booking this venue?" value={data.requestedBy} onChange={handleInputChange} required />
        <FieldError id="requested-by-error" message={errors['requested-by']} />
      </FormField>

      {listsError && <Alert title="Booking options couldn't be loaded" description="Your details are saved. Check your connection and try again." variant="error" action={<Button type="button" variant="secondary" size="sm" onClick={onRetryLists}>Retry</Button>} />}
      {!listsLoading && !listsError && venues.length === 0 && <Alert title="No venues are available" description="Try again later." variant="warning" style="filled" />}
      <div className="grid grid-cols-2 gap-4 portrait:grid-cols-1">
        <FormField label="Venue" htmlFor="venue" required>
          <Select.Root name="venue" items={venues.map((venue) => ({ label: venue.name, value: venue.id }))} value={data.venueId || null} onValueChange={handleVenueChange} disabled={listsLoading || Boolean(listsError)}>
            <Select.Trigger id="venue" aria-label="Venue" placeholder={listsLoading ? 'Loading…' : listsError ? 'Booking options unavailable' : 'Choose a venue'} aria-invalid={Boolean(errors.venue) || undefined} aria-describedby={errors.venue ? 'venue-error' : undefined} />
            <Select.Content>{venues.map(renderVenueOption)}</Select.Content>
          </Select.Root>
          <FieldError id="venue-error" message={errors.venue} />
        </FormField>

        <FormField label="Event" htmlFor="event" required>
          <Select.Root name="event" items={eventItems} value={data.eventId || null} onValueChange={handleEventChange} disabled={listsLoading || Boolean(listsError)}>
            <Select.Trigger id="event" aria-label="Event" placeholder={listsLoading ? 'Loading…' : listsError ? 'Booking options unavailable' : 'Choose an event'} aria-invalid={Boolean(errors.event) || undefined} aria-describedby={errors.event ? 'event-error' : undefined} />
            <Select.Content>
              {events.map(renderEventOption)}
              <Select.Item value={VENUE_EVENT_OTHER_ID}>Other</Select.Item>
            </Select.Content>
          </Select.Root>
          <FieldError id="event-error" message={errors.event} />
        </FormField>
      </div>

      {isOtherEvent && (
        <FormField label="What is the event?" htmlFor="event-other" required>
          <Input id="event-other" aria-label="What is the event?" aria-invalid={Boolean(errors['event-other']) || undefined} aria-describedby={errors['event-other'] ? 'event-other-error' : undefined} name="eventOther" autoComplete="off" placeholder="e.g. Choir auditions" value={data.eventOther} onChange={handleInputChange} required />
          <FieldError id="event-other-error" message={errors['event-other']} />
        </FormField>
      )}

      <div id="venue-slots" role="group" tabIndex={-1} aria-label="Venue date and time slots" aria-describedby={errors['venue-slots'] ? 'venue-slots-error' : undefined} className="flex flex-col gap-1.5 outline-none">
        <DateSlotPicker.Root selectedDate={selectedDate} onSelectDate={onDateChange} slots={slots} selectedSlotIds={selectedSlotIds} onSelectedSlotIdsChange={onSlotsChange}>
          <DateSlotPicker.Calendar today={today} isDateDisabled={isDateDisabled} />
          <DateSlotPicker.Slots>
            {slotsLoading && <DateSlotPicker.Loading label="Loading times" />}
            {!slotsLoading && slotsError && <Alert title="Availability couldn't be loaded" description="Your details are saved. Check your connection and try again." variant="error" action={<Button type="button" variant="secondary" size="sm" onClick={onRetrySlots}>Retry</Button>} />}
            {!slotsLoading && !slotsError && !hasVenueAndDate && (
              <DateSlotPicker.Empty icon={<CalendarXmark />} title="Choose a venue" description="Time slots appear as soon as a venue is selected." />
            )}
            {!slotsLoading && !slotsError && hasVenueAndDate && slots.length === 0 && (
              <DateSlotPicker.Empty icon={<CalendarXmark />} title="No times available" description="Try a different date." />
            )}
            {hasSlots && slots.map(renderSlot)}
          </DateSlotPicker.Slots>
        </DateSlotPicker.Root>
        {hasSlots && <Paragraph.xs className="text-tertiary">To book longer, choose a second time.</Paragraph.xs>}
        <FieldError id="venue-slots-error" message={errors['venue-slots']} />
      </div>

      <VenueRecurrenceFields value={data.recurrence} bookingDate={data.bookingDate} errors={errors} onChange={onRecurrenceChange} />
    </div>
  )
}
