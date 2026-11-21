import { bookingTextFields, requestTextFields } from './submission-draft-values'
import type { RequestFormData } from '../types/request'
import type { BookingFormData } from '../types/booking'
import type { VenueBookingFormData } from '../types/venue-booking'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isDateTimeParts(value: unknown): boolean {
  return value === undefined || (isRecord(value) && typeof value.date === 'string' && typeof value.time === 'string')
}

function isVenueRecurrence(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (typeof value.custom !== 'boolean') return false
  if (!['day', 'week', 'month'].includes(String(value.frequency))) return false
  if (!Number.isSafeInteger(value.interval)) return false
  if (!Array.isArray(value.weekdays) || value.weekdays.length > 7 || !value.weekdays.every((day) => Number.isInteger(day) && day >= 1 && day <= 7)) return false
  if (new Set(value.weekdays).size !== value.weekdays.length) return false
  // Incomplete selections are valid drafts; submit validation owns completeness.
  if (value.end === null) return true
  if (!isRecord(value.end) || !['year_end', 'date', 'count'].includes(String(value.end.type))) return false
  if (value.end.type === 'date') return typeof value.end.date === 'string' && (value.end.date === '' || /^\d{4}-\d{2}-\d{2}$/.test(value.end.date))
  if (value.end.type === 'count') return Number.isSafeInteger(value.end.count)
  return true
}

export function isRequestFormData(value: unknown): value is RequestFormData {
  if (!isRecord(value)) return false

  return requestTextFields.every((field) => typeof value[field] === 'string')
    && typeof value.category === 'string'
    && isDateTimeParts(value.dueDateParts)
}

export function isBookingFormData(value: unknown): value is BookingFormData {
  if (!isRecord(value)) return false

  return bookingTextFields.every((field) => typeof value[field] === 'string')
    && isStringArray(value.requestedEquipment)
    && (value.requestedEquipmentQuantities === undefined || isRecord(value.requestedEquipmentQuantities))
    && isDateTimeParts(value.checkedOutAtParts) && isDateTimeParts(value.expectedReturnAtParts)
}

export function isVenueBookingFormData(value: unknown): value is VenueBookingFormData {
  if (!isRecord(value)) return false

  return typeof value.requestedBy === 'string'
    && typeof value.venueId === 'string'
    && typeof value.eventId === 'string'
    && typeof value.eventOther === 'string'
    && typeof value.bookingDate === 'string'
    && isStringArray(value.slotStarts)
    && (value.recurrence === undefined || value.recurrence === null || isVenueRecurrence(value.recurrence))
}

