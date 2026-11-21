import { useEffect, useMemo } from "react";
import { getEquipmentBookings } from "./equipment-bookings";
import { useEquipment } from "./equipment-provider";

/** Reads the cached bookings collection for the item; no per-item request. */
export function useEquipmentBookings(equipmentId: string) {
  const { state, actions: { loadBookings, retryBookings } } = useEquipment();

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const bookings = useMemo(() => getEquipmentBookings(state.bookings, equipmentId), [state.bookings, equipmentId]);

  return { state: { bookings, isLoading: state.isInitialLoadingBookings, error: state.bookingsError }, actions: { retry: retryBookings } };
}
