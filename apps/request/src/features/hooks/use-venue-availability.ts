import { useCurrentTime } from '@moc/ui/hooks/use-current-time'
import { useQuery } from '@tanstack/react-query'
import { fetchPublicVenueCatalog } from '@/data/fetch-venues'
import { fetchPublicVenueEvents } from '@/data/fetch-venue-events'
import { fetchVenueAvailability } from '@/data/fetch-venue-availability'
import { workspaceId } from '@/lib/workspace'
import { currentCalendarDateKey, parseCalendarDateKey } from '@/lib/utils'
import { getVenueSlotOptions } from '@/features/venue-slots'
import type { PublicVenue, PublicVenueEvent } from '@moc/types/venues'
import type { VenueAvailabilitySlot } from '@/types/venue-booking'

export const publicVenueListsQueryKey = ['public', workspaceId, 'venue-lists'] as const
export const publicVenueAvailabilityQueryKey = (venueId: string, bookingDate: string) =>
  ['public', workspaceId, 'venue-availability', venueId, bookingDate] as const

function gridTimeZone(slots: VenueAvailabilitySlot[]): string | null {
  return slots[0]?.timeZone ?? null
}

function getErrorMessage(error: unknown, fallback: string): string | null {
  return error instanceof Error ? error.message : error ? fallback : null
}

export function useVenueAvailability(venueId: string, bookingDate: string, reservedSlotStarts: string[] = []) {
  const now = useCurrentTime()
  const lists = useQuery({
    queryKey: publicVenueListsQueryKey,
    queryFn: async (): Promise<{ venues: PublicVenue[]; events: PublicVenueEvent[]; timeZone: string }> => {
      const [catalog, events] = await Promise.all([fetchPublicVenueCatalog(), fetchPublicVenueEvents()])
      return { ...catalog, events }
    },
    staleTime: 5 * 60_000,
  })
  const availability = useQuery({
    queryKey: publicVenueAvailabilityQueryKey(venueId, bookingDate),
    queryFn: () => fetchVenueAvailability(venueId, bookingDate),
    enabled: Boolean(venueId && bookingDate),
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  })
  const venues = lists.data?.venues ?? []
  const events = lists.data?.events ?? []
  const slots = availability.data ?? []
  const selectedVenue = venues.find((venue) => venue.id === venueId) ?? null

  function retryLists() {
    return lists.refetch()
  }

  function retrySlots() {
    return availability.refetch()
  }

  return {
    state: {
      venues,
      events,
      today: parseCalendarDateKey(currentCalendarDateKey(lists.data?.timeZone, now)) ?? now,
      listsLoading: lists.isPending,
      listsError: lists.data === undefined ? getErrorMessage(lists.error, 'Failed to load venues') : null,
      selectedVenue,
      slots: getVenueSlotOptions(slots, reservedSlotStarts),
      timeZone: lists.data?.timeZone ?? gridTimeZone(slots),
      slotsLoading: Boolean(venueId && bookingDate) && availability.isPending,
      slotsError: availability.data === undefined ? getErrorMessage(availability.error, 'Failed to load availability') : null,
    },
    actions: { retryLists, retrySlots },
  }
}
