import type { Booking } from '@moc/types/equipment'
import type { Request } from '@moc/types/requests'
import type { VenueBooking } from '@moc/types/venues'
import { getBrowserTimeZone } from '@moc/utils/browser-date-time'
import { formatDate, formatDateTime, formatTime, getDayKey } from '@moc/utils/date-format'
import { parseDateTimeInputToUtcIso } from '@moc/utils/zoned-date-time'

export type WorkAttentionKind = 'request-overdue' | 'equipment-not-returned' | 'equipment-not-collected' | 'venue-awaiting-approval'
export type WorkAttentionLabel = 'Overdue' | 'Not returned' | 'Not collected' | 'Needs approval'

export type WorkAttention = {
  kind: WorkAttentionKind
  label: WorkAttentionLabel
  /** The moment the work was due, or the start of a booking awaiting approval. */
  at: Date
  allDay: boolean
  /** Overdue work has missed its time; awaiting approval is only upcoming. */
  overdue: boolean
}

const awaitingApprovalDays = 7
const dayMs = 86_400_000

function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function parseDue(value: string | null | undefined, timezone: string): { at: Date; allDay: boolean } | null {
  if (!value) return null
  try {
    const allDay = isDateOnly(value)
    const at = new Date(allDay ? parseDateTimeInputToUtcIso(`${value}T00:00`, timezone) : value)
    return Number.isFinite(at.getTime()) ? { at, allDay } : null
  } catch {
    return null
  }
}

function getNextDayStart(at: Date, timezone: string): Date {
  const next = new Date(`${getDayKey(at, timezone)}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return new Date(parseDateTimeInputToUtcIso(`${next.toISOString().slice(0, 10)}T00:00`, timezone))
}

function hasPassed(due: { at: Date; allDay: boolean }, now: Date, timezone: string): boolean {
  return (due.allDay ? getNextDayStart(due.at, timezone) : due.at).getTime() <= now.getTime()
}

export function getRequestAttention(request: Pick<Request, 'status' | 'dueDate'>, now: Date, timezone = getBrowserTimeZone()): WorkAttention | null {
  if (request.status === 'completed' || request.status === 'archived') return null
  const due = parseDue(request.dueDate, timezone)
  if (!due || !hasPassed(due, now, timezone)) return null
  return { kind: 'request-overdue', label: 'Overdue', ...due, overdue: true }
}

export function getBookingAttention(booking: Pick<Booking, 'status' | 'checkedOutDate' | 'expectedReturnAt' | 'returnedDate'>, now: Date): WorkAttention | null {
  if (booking.returnedDate !== null) return null
  const isCollection = booking.status === 'booked'
  if (!isCollection && booking.status !== 'checked_out') return null
  const at = new Date(isCollection ? booking.checkedOutDate : booking.expectedReturnAt)
  if (!Number.isFinite(at.getTime()) || at.getTime() > now.getTime()) return null
  return isCollection
    ? { kind: 'equipment-not-collected', label: 'Not collected', at, allDay: false, overdue: true }
    : { kind: 'equipment-not-returned', label: 'Not returned', at, allDay: false, overdue: true }
}

/** A pending venue booking whose next occurrence starts within the coming week. */
export function getVenueApprovalAttention(booking: Pick<VenueBooking, 'status' | 'startsAt' | 'occurrences'>, now: Date): WorkAttention | null {
  if (booking.status !== 'auto') return null
  const starts = booking.occurrences.length ? booking.occurrences.map((occurrence) => occurrence.startsAt) : [booking.startsAt]
  const next = starts.map((value) => new Date(value)).find((at) => at.getTime() > now.getTime())
  if (!next || next.getTime() - now.getTime() > awaitingApprovalDays * dayMs) return null
  return { kind: 'venue-awaiting-approval', label: 'Needs approval', at: next, allDay: false, overdue: false }
}

/** Compact reason such as `Overdue · due Fri 20 Nov` or `Not returned · due 17:00`. */
export function getAttentionReason(attention: WorkAttention, now: Date, timezone = getBrowserTimeZone()): string {
  const options = { timeZone: timezone, now }
  const isToday = getDayKey(attention.at, timezone) === getDayKey(now, timezone)
  const prefix = attention.kind === 'venue-awaiting-approval' ? 'starts' : 'due'
  if (attention.allDay) return `${attention.label} · ${prefix} ${formatDate(attention.at, options)}`
  const when = isToday ? formatTime(attention.at, options) : formatDateTime(attention.at, options)
  return `${attention.label} · ${prefix} ${when}`
}
