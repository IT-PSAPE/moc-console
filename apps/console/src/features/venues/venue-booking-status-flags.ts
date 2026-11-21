import type { VenueBooking } from "@moc/types/venues";

export type VenueBookingStatusFlags = {
    canApprove: boolean;
    canReject: boolean;
    canCancel: boolean;
    canRestore: boolean;
};

/**
 * Which staff decisions the booking's stored status allows right now,
 * mirroring api_apply_telegram_action's transitions: approve only from
 * 'auto', reject from 'auto' or 'approved', restore from 'cancelled' or
 * 'rejected'. Cancel applies to bookings that still hold their slots.
 */
export function getVenueBookingStatusFlags(booking: VenueBooking, canUpdate: boolean): VenueBookingStatusFlags {
    return {
        canApprove: canUpdate && booking.status === "auto",
        canReject: canUpdate && (booking.status === "auto" || booking.status === "approved"),
        canCancel: canUpdate && (booking.status === "auto" || booking.status === "approved"),
        canRestore: canUpdate && (booking.status === "cancelled" || booking.status === "rejected"),
    };
}
