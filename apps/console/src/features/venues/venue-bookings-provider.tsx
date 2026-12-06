import { fetchVenueBookingById, fetchVenueBookings } from '@/data/fetch-venue-bookings'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { useWorkspace } from '@/lib/workspace-context'
import type { VenueBooking } from '@moc/types/venues'
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { useMatch } from 'react-router-dom'
import { useCurrentTime } from '@moc/ui/hooks/use-current-time'
import { routes } from '@/screens/console-routes'

type VenueBookingsContextValue = {
    state: {
        bookings: VenueBooking[]
        isLoading: boolean
        isInitialLoading: boolean
        error: Error | null
        /**
         * One instant shared by every list/kanban/calendar render pass, so
         * deriveVenueBookingPhase never disagrees across rows mid-render. It
         * refreshes every minute, even when polling returns unchanged data.
         */
        at: Date
    }
    actions: {
        loadBookings: () => Promise<void>
        retryBookings: () => Promise<void>
        syncVenueBooking: (booking: VenueBooking) => void
        refreshVenueBooking: (id: string, signal: AbortSignal) => Promise<boolean>
    }
}

const VenueBookingsContext = createContext<VenueBookingsContextValue | null>(null)
const emptyBookings: VenueBooking[] = []

export function VenueBookingsProvider({ children }: { children: ReactNode }) {
    const { currentWorkspaceId } = useWorkspace()
    const at = useCurrentTime()
    const refreshWhileVisible = Boolean(useMatch(routes.venues))
    const { data: bookings, error, isLoading, isInitialLoading, load, publishEntity, removeEntity } = useWorkspaceResource({ deferInitialLoad: true, emptyValue: emptyBookings, fetcher: fetchVenueBookings, resource: 'venue-bookings', workspaceId: currentWorkspaceId, refreshWhileVisible })

    const loadBookings = useCallback(async () => {
        await load()
    }, [load])

    const retryBookings = useCallback(async () => {
        await load(true)
    }, [load])

    const syncVenueBooking = useCallback((booking: VenueBooking) => {
        publishEntity(booking)
    }, [publishEntity])

    const refreshVenueBooking = useCallback(async (id: string, signal: AbortSignal): Promise<boolean> => {
        if (!currentWorkspaceId) throw new Error('Select a workspace')
        const booking = await fetchVenueBookingById(id, currentWorkspaceId)
        signal.throwIfAborted()
        if (booking) publishEntity(booking)
        else removeEntity(id)
        return Boolean(booking)
    }, [currentWorkspaceId, publishEntity, removeEntity])

    const value = useMemo<VenueBookingsContextValue>(() => ({
        state: { bookings, isLoading, isInitialLoading, error, at },
        actions: { loadBookings, retryBookings, syncVenueBooking, refreshVenueBooking },
    }), [at, bookings, error, isInitialLoading, isLoading, loadBookings, retryBookings, syncVenueBooking, refreshVenueBooking])

    return <VenueBookingsContext.Provider value={value}>{children}</VenueBookingsContext.Provider>
}

export function useVenueBookings() {
    const context = useContext(VenueBookingsContext)

    if (!context) {
        throw new Error('useVenueBookings must be used within a VenueBookingsProvider')
    }

    return context
}
