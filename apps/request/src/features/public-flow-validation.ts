import { VENUE_EVENT_OTHER_ID } from '@moc/types/venues'
import { invalidBrowserDateTimeMessage, resolveBrowserDateTimeInput } from '@moc/utils/browser-date-time'
import { compareTimestamps } from '@moc/utils/compare-timestamps'
import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'
import type { BookingFormData } from '@/types/booking'
import type { RequestFormData } from '@/types/request'
import type { VenueBookingFormData } from '@/types/venue-booking'

function getRequiredTextError(value: string, message: string, maximum?: number): string | undefined {
  if (!value.trim()) return message
  if (maximum !== undefined && [...value].length > maximum) return `Use ${maximum.toLocaleString('en-US')} characters or fewer.`
  return undefined
}

type DateTimeErrorOptions = {
  field: string
  value: string
  instant: string | null
  parts?: DateTimeFieldsDraftValue
  missing: string
  now?: number
}

function getDateTimeErrors({ field, value, instant, parts, missing, now }: DateTimeErrorOptions): StepValidationErrors {
  if (!value) return { [`${field}-${parts?.date ? 'time' : 'date'}`]: missing }
  if (!instant) return { [`${field}-time`]: invalidBrowserDateTimeMessage }
  if (now !== undefined && Date.parse(instant) <= now) return { [`${field}-date`]: 'Choose a date and time in the future.' }
  return {}
}

export function getRequestCategoryError(category: string, availableCategories?: readonly string[]): string | undefined {
  if (!category) return 'Choose a request category.'
  if (availableCategories && !availableCategories.includes(category)) return 'This category is no longer available. Choose a replacement.'
}

export function getRequestStepErrors(step: number, data: RequestFormData, availableCategories?: readonly string[], originalDueDate?: string, now = Date.now()): StepValidationErrors {
  if (step === 1) {
    const titleError = getRequiredTextError(data.title, 'Enter a request title.', 120)
    const requestedByError = getRequiredTextError(data.requestedBy, 'Enter the requester’s name.', 200)
    const categoryError = getRequestCategoryError(data.category, availableCategories)
    const dueInstant = resolveBrowserDateTimeInput(data.dueDate, originalDueDate)
    // A due date that was already saved may have passed since; only a changed or new date must be in the future.
    const dueDateUnchanged = originalDueDate !== undefined && dueInstant !== null && Date.parse(dueInstant) === Date.parse(originalDueDate)

    return {
      ...(titleError ? { title: titleError } : {}),
      ...(requestedByError ? { 'requested-by': requestedByError } : {}),
      ...(categoryError ? { category: categoryError } : {}),
      ...getDateTimeErrors({
        field: 'due-date', value: data.dueDate, instant: dueInstant,
        parts: data.dueDateParts, missing: 'Enter a due date and time.', now: dueDateUnchanged ? undefined : now,
      }),
    }
  }

  if (step === 2) {
    const whoError = getRequiredTextError(data.who, 'Enter who is involved or responsible.', 4000)
    const whatError = getRequiredTextError(data.what, 'Enter what needs to be done.', 4000)
    const whenError = getRequiredTextError(data.whenText, 'Enter when this needs to happen.', 4000)
    const whereError = getRequiredTextError(data.whereText, 'Enter where this will take place.', 4000)
    const whyError = getRequiredTextError(data.why, 'Enter why this is needed.', 4000)
    const howError = getRequiredTextError(data.how, 'Enter how this should be executed.', 4000)

    return {
      ...(whoError ? { who: whoError } : {}),
      ...(whatError ? { what: whatError } : {}),
      ...(whenError ? { 'when-text': whenError } : {}),
      ...(whereError ? { 'where-text': whereError } : {}),
      ...(whyError ? { why: whyError } : {}),
      ...(howError ? { how: howError } : {}),
    }
  }

  if (step === 3 && [...data.flow].length > 10000) return { flow: 'Use 10,000 characters or fewer.' }

  return {}
}

type BookingSchedule = Pick<BookingFormData, 'checkedOutAt' | 'expectedReturnAt'>

export function getBookingSchedule(data: BookingSchedule, original?: BookingSchedule): { checkout: string | null; expectedReturn: string | null; orderError?: string } {
  const checkout = resolveBrowserDateTimeInput(data.checkedOutAt, original?.checkedOutAt)
  const expectedReturn = resolveBrowserDateTimeInput(data.expectedReturnAt, original?.expectedReturnAt)
  const order = checkout && expectedReturn ? compareTimestamps(expectedReturn, checkout) : undefined
  return { checkout, expectedReturn, orderError: order !== undefined && order <= 0 ? 'Expected return must be after checkout.' : undefined }
}

export function getBookingStepErrors(step: number, data: BookingFormData, now = Date.now(), original?: BookingSchedule): StepValidationErrors {
  if (step === 1) {
    const titleError = getRequiredTextError(data.title, 'Enter a booking title.', 120)
    const bookedByError = getRequiredTextError(data.bookedBy, 'Enter the person booking this equipment.', 200)
    const { checkout, expectedReturn, orderError } = getBookingSchedule(data, original)

    return {
      ...(titleError ? { title: titleError } : {}),
      ...(bookedByError ? { 'booked-by': bookedByError } : {}),
      ...getDateTimeErrors({ field: 'checkout', value: data.checkedOutAt, instant: checkout, parts: data.checkedOutAtParts, missing: 'Enter a checkout date and time.', now }),
      ...getDateTimeErrors({ field: 'expected-return', value: data.expectedReturnAt, instant: expectedReturn, parts: data.expectedReturnAtParts, missing: 'Enter an expected return date and time.', now }),
      ...(orderError ? { 'expected-return-date': orderError } : {}),
    }
  }

  return step === 2 ? getBookingEquipmentErrors(data) : {}
}

export function getBookingEquipmentErrors(data: Pick<BookingFormData, 'requestedEquipment' | 'otherEquipment'>, required = true): StepValidationErrors {
  if (required && data.requestedEquipment.length === 0 && !data.otherEquipment.trim()) {
    return { 'booking-equipment': 'Choose equipment or describe other equipment.' }
  }
  if ([...data.otherEquipment].length > 1000) return { 'booking-equipment': 'Use 1,000 characters or fewer for other equipment.' }

  return {}
}

export function getVenueBookingStepErrors(step: number, data: VenueBookingFormData, now = Date.now()): StepValidationErrors {
  if (step === 1) {
    const requestedByError = getRequiredTextError(data.requestedBy, 'Enter the requester’s name.', 200)
    const isOtherEvent = data.eventId === VENUE_EVENT_OTHER_ID
    const recurrence = data.recurrence
    const recurrenceInvalid = recurrence && (
      recurrence.interval < 1
      || recurrence.interval > 365
      || recurrence.weekdays.length > 7
      || new Set(recurrence.weekdays).size !== recurrence.weekdays.length
      || (recurrence.frequency === 'week' && recurrence.weekdays.length === 0)
    )
    const recurrenceEndInvalid = recurrence && (
      !recurrence.end
      || (recurrence.end.type === 'date' && (!recurrence.end.date || recurrence.end.date < data.bookingDate))
      || (recurrence.end.type === 'count' && (recurrence.end.count < 2 || recurrence.end.count > 366))
    )

    return {
      ...(requestedByError ? { 'requested-by': requestedByError } : {}),
      ...(!data.venueId ? { venue: 'Choose a venue.' } : {}),
      ...(!data.eventId ? { event: 'Choose an event.' } : {}),
      ...(isOtherEvent && !data.eventOther.trim() ? { 'event-other': 'Describe the event.' } : {}),
      ...(isOtherEvent && [...data.eventOther.trim()].length > 120 ? { 'event-other': 'Use 120 characters or fewer.' } : {}),
      ...(data.slotStarts.length === 0 ? { 'venue-slots': 'Choose at least one time slot.' } : {}),
      ...(data.slotStarts.some(slot => !Number.isFinite(Date.parse(slot)) || Date.parse(slot) <= now) ? { 'venue-slots': 'Choose time slots in the future.' } : {}),
      ...(recurrenceInvalid ? { recurrence: 'Choose a valid repeat pattern.' } : {}),
      ...(recurrenceEndInvalid ? { 'recurrence-end': 'Choose a valid end for the repeat pattern.' } : {}),
    }
  }

  return {}
}
