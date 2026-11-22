import { memo } from 'react'
import type { VenueBooking } from '@moc/types/venues'
import { ActionRow } from '@moc/ui/components/display/action-row'
import { ResponsiveDetailAction } from '@/features/responsive-detail-action'
import { routes } from '@/screens/console-routes'
import { useVenueBookingStatusFlags } from './use-venue-booking-permissions'
import { VenueBookingItemContent } from './venue-booking-item-content'
import { VenueBookingPhaseBadge } from './venue-booking-phase-badge'
import { VenueBookingRowAction } from './venue-booking-row-action'

type VenueBookingListRowProps = { booking: VenueBooking; onSelect: (value: VenueBooking) => void }

/** A list row that only re-renders when its own record changes, not when another record is selected. */
export const VenueBookingListRow = memo(function VenueBookingListRow({ booking, onSelect }: VenueBookingListRowProps) {
    const { canApprove } = useVenueBookingStatusFlags(booking)

    function handleSelect() {
        onSelect(booking)
    }

    return (
        <ActionRow.Root>
            <ActionRow.Main>
                <ResponsiveDetailAction.Card mobileHref={`/${routes.venues}/${booking.id}`} onActivate={handleSelect}>
                    <VenueBookingItemContent booking={booking}>
                        <VenueBookingPhaseBadge booking={booking} />
                    </VenueBookingItemContent>
                </ResponsiveDetailAction.Card>
            </ActionRow.Main>
            {canApprove && <VenueBookingRowAction booking={booking} />}
        </ActionRow.Root>
    )
})
