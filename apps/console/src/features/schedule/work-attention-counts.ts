import { getBookingAttention, getRequestAttention, getVenueApprovalAttention } from './work-attention'
import type { ScheduleData } from './schedule-types'

export type WorkAttentionCounts = { requests: number; bookings: number; venueBookings: number; total: number }

/** How many records in each Work collection need attention right now. */
export function getWorkAttentionCounts({ requests, bookings, venueBookings }: ScheduleData, now: Date): WorkAttentionCounts {
  const overdue = requests.filter((request) => getRequestAttention(request, now) !== null).length
  const equipment = bookings.filter((booking) => getBookingAttention(booking, now) !== null).length
  const approvals = venueBookings.filter((booking) => getVenueApprovalAttention(booking, now) !== null).length
  return { requests: overdue, bookings: equipment, venueBookings: approvals, total: overdue + equipment + approvals }
}
