import { useWorkspace } from '@/lib/workspace-context'
import type { VenueBooking } from '@moc/types/venues'
import { getVenueBookingStatusFlags, type VenueBookingStatusFlags } from './venue-booking-status-flags'

export function useVenueBookingPermissions(): { canUpdate: boolean } {
  const { role } = useWorkspace()
  return { canUpdate: role?.can_update === true }
}

export function useVenueBookingStatusFlags(booking: VenueBooking): VenueBookingStatusFlags & { canManageBooking: boolean } {
  const { canUpdate } = useVenueBookingPermissions()
  return { ...getVenueBookingStatusFlags(booking, canUpdate), canManageBooking: canUpdate }
}
