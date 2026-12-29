import { formatRequestedEquipment, listRequestedEquipment } from '@moc/types/equipment'
import { formatVenueRecurrenceEndLabel, formatVenueRecurrenceLabel, VENUE_EVENT_OTHER_ID } from '@moc/types/venues'
import type { DateTimeFieldsDraftValue } from '@moc/ui/hooks/use-date-time-fields'
import { getEditConflictDetails, type EditConflictDetail, type EditConflictFields } from '@moc/utils/edit-conflict-details'
import type { EditConflictChoice, EditFieldGroup } from '@moc/utils/reconcile-edit'
import { formatDate, formatTime } from '@moc/utils/date-format'
import { formatBrowserDateTimeInput } from '@/lib/utils'
import { venueRecurrenceWeekdays } from '@/features/venue-recurrence'
import type { BookingFormData } from '@/types/booking'
import type { RequestFormData } from '@/types/request'
import type { VenueBookingFormData } from '@/types/venue-booking'

type ConflictEditor<Data> = {
  state: { data: Data; savedData: Data; conflicts: readonly EditFieldGroup<Data>[]; canResolve: boolean }
  actions: { resolveConflict: (id: string, choice: EditConflictChoice) => void }
}

export function getTrackingConflictFeedback<Data extends object>({ state, actions }: ConflictEditor<Data>, fields: EditConflictFields<Data>): { conflicts: EditConflictDetail[]; onResolve: ConflictEditor<Data>['actions']['resolveConflict']; disabled: boolean } {
  return { conflicts: getEditConflictDetails(state.conflicts, state.data, state.savedData, fields), onResolve: actions.resolveConflict, disabled: !state.canResolve }
}

function formatDateParts(value: string, parts?: DateTimeFieldsDraftValue): string {
  if (value) return formatBrowserDateTimeInput(value) || value.replace('T', ' ')
  if (!parts) return ''
  return [parts.date ? formatDate(parts.date + 'T12:00:00') : 'No date', parts.time || 'No time'].join(' · ')
}

export function getRequestConflictFields(categories: readonly { value: string; label: string }[]): EditConflictFields<RequestFormData> {
  return {
    title: { label: 'Title' },
    requestedBy: { label: 'Requested by' },
    category: { label: 'Category', format: data => categories.find(category => category.value === data.category)?.label ?? data.category },
    dueDate: { label: 'Due date', format: data => formatDateParts(data.dueDate, data.dueDateParts) },
    who: { label: 'Who' },
    what: { label: 'What' },
    whenText: { label: 'When' },
    whereText: { label: 'Where' },
    why: { label: 'Why' },
    how: { label: 'How' },
    flow: { label: 'Flow of events' },
  }
}

function formatRequestedEquipmentDraft(data: BookingFormData): string {
  return listRequestedEquipment(data.requestedEquipment, data.requestedEquipmentQuantities).map(formatRequestedEquipment).join(', ')
}

export const bookingConflictFields: EditConflictFields<BookingFormData> = {
  title: { label: 'Title' },
  bookedBy: { label: 'Requested by' },
  checkedOutAt: { label: 'Checkout', format: data => formatDateParts(data.checkedOutAt, data.checkedOutAtParts) },
  expectedReturnAt: { label: 'Expected return', format: data => formatDateParts(data.expectedReturnAt, data.expectedReturnAtParts) },
  requestedEquipment: { label: 'Requested equipment', format: formatRequestedEquipmentDraft },
  otherEquipment: { label: 'Other equipment' },
}

type Option = { id: string; name: string }

export function getVenueConflictFields(venues: readonly Option[], events: readonly Option[], timeZone: string): EditConflictFields<VenueBookingFormData> {
  function formatSchedule(data: VenueBookingFormData): string {
    function formatSlot(slot: string): string { return formatTime(slot, { timeZone, showZone: true }) }
    const weekdays = data.recurrence?.weekdays ?? []
    const weekdayLabels = venueRecurrenceWeekdays.filter(day => weekdays.includes(day.value)).map(day => day.label)
    return [
      venues.find(venue => venue.id === data.venueId)?.name ?? 'Venue unavailable',
      data.bookingDate ? formatDate(data.bookingDate + 'T12:00:00') : 'No date selected',
      data.slotStarts.map(formatSlot).join(', ') || 'No times selected',
      [formatVenueRecurrenceLabel(data.recurrence), weekdayLabels.join(', ')].filter(Boolean).join(' · '),
      formatVenueRecurrenceEndLabel(data.recurrence),
    ].filter(Boolean).join('\n')
  }

  function formatEvent(data: VenueBookingFormData): string {
    if (data.eventId === VENUE_EVENT_OTHER_ID) return data.eventOther || 'Other'
    return events.find(event => event.id === data.eventId)?.name ?? (data.eventId ? 'Event unavailable' : '')
  }

  return {
    requestedBy: { label: 'Requested by' },
    venueId: { label: 'Venue schedule', format: formatSchedule },
    eventId: { label: 'Event', format: formatEvent },
  }
}
