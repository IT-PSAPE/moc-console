import { useMemo } from "react";
import type { VenueBooking, VenueBookingPhase } from "@moc/types/venues";
import { deriveVenueBookingSeriesPhase } from "@moc/types/venues";
import { getVenueApprovalAttention, type WorkAttention } from "@/features/schedule/work-attention";
import { useVenueBookings } from "./venue-bookings-provider";

/** The booking's phase and approval attention, derived against the provider's shared instant so every row agrees. */
export function useVenueBookingStatus(booking: VenueBooking): { phase: VenueBookingPhase; attention: WorkAttention | null } {
  const { state: { at } } = useVenueBookings();
  return useMemo(() => ({
    phase: deriveVenueBookingSeriesPhase(booking.status, booking.occurrences, at, booking),
    attention: getVenueApprovalAttention(booking, at),
  }), [at, booking]);
}
