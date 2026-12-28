import { formatTime } from '@moc/utils/date-format'
import type { VenueAvailabilitySlot, VenueBookingFormData } from '@/types/venue-booking'

export type VenueSlotOption = { id: string; label: string; available: boolean }

function slotId(value: string): string {
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toISOString() : value
}

export function normalizeVenueSlotStarts(values: string[]): string[] {
  return Array.from(new Set(values.map(slotId))).sort()
}

export function getVenueSlotOptions(slots: VenueAvailabilitySlot[], reservedSlotStarts: string[]): VenueSlotOption[] {
  const reserved = new Set(normalizeVenueSlotStarts(reservedSlotStarts))
  const labels = new Map<string, number>()
  const byInstant = new Map<string, VenueAvailabilitySlot>()
  for (const slot of slots) byInstant.set(slotId(slot.slotStart), slot)

  const items = Array.from(byInstant, ([id, slot]) => {
    const label = formatTime(id, { timeZone: slot.timeZone })
    labels.set(label, (labels.get(label) ?? 0) + 1)
    return { id, label, timeZone: slot.timeZone, available: slot.available || reserved.has(id) }
  })

  return items.sort((left, right) => left.id.localeCompare(right.id)).map(({ id, label, timeZone, available }) => ({
    id, label: (labels.get(label) ?? 0) > 1 ? formatTime(id, { timeZone, showZone: true }) : label, available,
  }))
}

export function getSelectableVenueSlotIds(selected: string[], options: VenueSlotOption[]): string[] {
  const available = new Set(options.filter((option) => option.available).map((option) => option.id))
  const ids = normalizeVenueSlotStarts(selected)
  return ids.every((id) => available.has(id)) ? ids : []
}

export function matchesVenueSchedule(first: VenueBookingFormData, second: VenueBookingFormData): boolean {
  return first.venueId === second.venueId && first.bookingDate === second.bookingDate
    && JSON.stringify(normalizeVenueSlotStarts(first.slotStarts)) === JSON.stringify(normalizeVenueSlotStarts(second.slotStarts))
    && JSON.stringify(first.recurrence) === JSON.stringify(second.recurrence)
}
