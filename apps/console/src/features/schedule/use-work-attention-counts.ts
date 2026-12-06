import { useEffect, useMemo } from 'react'
import { useCurrentTime } from '@moc/ui/hooks/use-current-time'
import { useEquipment } from '../equipment/equipment-provider'
import { useRequests } from '../requests/request-provider'
import { useVenueBookings } from '../venues/venue-bookings-provider'
import { getWorkAttentionCounts, type WorkAttentionCounts } from './work-attention-counts'

const IDLE_LOAD_DELAY_MS = 1500

/**
 * Attention counts for the navigation. Once the current page has settled, it asks the three
 * Work providers to load anything they don't already hold fresh, so a deep link still shows
 * accurate counts; cached collections make no request.
 */
export function useWorkAttentionCounts(): WorkAttentionCounts {
  const now = useCurrentTime()
  const { state: { activeRequests }, actions: { loadActiveRequests } } = useRequests()
  const { state: { bookings }, actions: { loadBookings } } = useEquipment()
  const { state: { bookings: venueBookings }, actions: { loadBookings: loadVenueBookings } } = useVenueBookings()

  useEffect(() => {
    function loadWorkCollections(): void {
      void loadActiveRequests()
      void loadBookings()
      void loadVenueBookings()
    }
    const timer = window.setTimeout(loadWorkCollections, IDLE_LOAD_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [loadActiveRequests, loadBookings, loadVenueBookings])

  return useMemo(() => getWorkAttentionCounts({ requests: activeRequests, bookings, venueBookings }, now), [activeRequests, bookings, venueBookings, now])
}
