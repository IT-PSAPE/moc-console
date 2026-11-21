import { fetchBookings, fetchEquipment } from "@/data/fetch-equipment";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import type { Booking } from "@moc/types/equipment/booking";
import type { Equipment } from "@moc/types/equipment/equipment";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useMatch } from "react-router-dom";
import { routes } from "@/screens/console-routes";
import { reconcileWorkspaceEntityData } from "@/data/workspace-resource-cache";

type EquipmentContextValue = {
  state: {
    equipment: Equipment[];
    bookings: Booking[];
    isLoadingEquipment: boolean;
    isInitialLoadingEquipment: boolean;
    isLoadingBookings: boolean;
    isInitialLoadingBookings: boolean;
    equipmentError: Error | null;
    bookingsError: Error | null;
  };
  actions: {
    loadEquipment: () => Promise<void>;
    refreshEquipment: () => Promise<void>;
    retryEquipment: () => Promise<void>;
    loadBookings: () => Promise<void>;
    retryBookings: () => Promise<void>;
    addEquipment: (equipment: Equipment) => void;
    syncEquipment: (equipment: Equipment) => void;
    removeEquipment: (id: string) => void;
    syncBooking: (booking: Booking) => void;
    removeBooking: (id: string) => void;
    removeBookingItemsByEquipmentId: (equipmentId: string) => void;
  };
};

const EquipmentContext = createContext<EquipmentContextValue | null>(null);
const emptyEquipment: Equipment[] = [];
const emptyBookings: Booking[] = [];

export function EquipmentProvider({ children }: { children: ReactNode }) {
  const { currentWorkspaceId } = useWorkspace();
  const refreshWhileVisible = Boolean(useMatch(routes.bookings));
  const { data: equipment, error: equipmentError, isLoading: isLoadingEquipment, isInitialLoading: isInitialLoadingEquipment, load: loadEquipmentResource, updateData: updateEquipment, setDetailData: setEquipmentDetail, publishEntity: syncEquipment } = useWorkspaceResource({ deferInitialLoad: true, emptyValue: emptyEquipment, fetcher: fetchEquipment, resource: "equipment", workspaceId: currentWorkspaceId });
  const { data: bookings, error: bookingsError, isLoading: isLoadingBookings, isInitialLoading: isInitialLoadingBookings, load: loadBookingsResource, updateData: updateBookings, setDetailData: setBookingDetail } = useWorkspaceResource({ deferInitialLoad: true, emptyValue: emptyBookings, fetcher: fetchBookings, resource: "bookings", workspaceId: currentWorkspaceId, refreshWhileVisible });

  const addEquipment = useCallback((newItem: Equipment) => {
    const latest = currentWorkspaceId && reconcileWorkspaceEntityData(currentWorkspaceId, 'equipment', newItem);
    if (!latest) return;
    setEquipmentDetail(latest.id, latest);
    updateEquipment((current) => [latest, ...current.filter((item) => item.id !== latest.id)]);
  }, [currentWorkspaceId, setEquipmentDetail, updateEquipment]);

  const removeEquipment = useCallback((id: string) => {
    setEquipmentDetail(id, null);
    updateEquipment((current) => current.filter((item) => item.id !== id));
  }, [setEquipmentDetail, updateEquipment]);

  const syncBooking = useCallback((updated: Booking) => {
    const latest = currentWorkspaceId && reconcileWorkspaceEntityData(currentWorkspaceId, 'bookings', updated);
    if (!latest) return;
    setBookingDetail(latest.id, latest);
    updateBookings((current) => {
      const exists = current.some((booking) => booking.id === latest.id);
      if (!exists) return [latest, ...current];
      return current.map((booking) => booking.id === latest.id ? latest : booking);
    });
  }, [currentWorkspaceId, setBookingDetail, updateBookings]);

  const removeBooking = useCallback((id: string) => {
    setBookingDetail(id, null);
    updateBookings((current) => current.filter((booking) => booking.id !== id));
  }, [setBookingDetail, updateBookings]);

  const removeBookingItemsByEquipmentId = useCallback((equipmentId: string) => {
    updateBookings((current) =>
      current.map((booking) => ({
        ...booking,
        items: booking.items.filter((item) => item.equipmentId !== equipmentId),
      })),
    );
  }, [updateBookings]);

  const loadEquipment = useCallback(async () => {
    await loadEquipmentResource();
  }, [loadEquipmentResource]);

  const refreshEquipment = useCallback(async () => {
    await loadEquipmentResource(true);
  }, [loadEquipmentResource]);

  const retryEquipment = useCallback(async () => {
    await loadEquipmentResource(true);
  }, [loadEquipmentResource]);

  const loadBookings = useCallback(async () => {
    await loadBookingsResource();
  }, [loadBookingsResource]);

  const retryBookings = useCallback(async () => {
    await loadBookingsResource(true);
  }, [loadBookingsResource]);

  const value = useMemo<EquipmentContextValue>(
    () => ({
      state: {
        equipment,
        bookings,
        isLoadingEquipment,
        isLoadingBookings,
        isInitialLoadingEquipment,
        isInitialLoadingBookings,
        equipmentError,
        bookingsError,
      },
      actions: { loadEquipment, refreshEquipment, retryEquipment, loadBookings, retryBookings, addEquipment, syncEquipment, removeEquipment, syncBooking, removeBooking, removeBookingItemsByEquipmentId },
    }),
    [addEquipment, bookings, bookingsError, equipment, equipmentError, isInitialLoadingBookings, isInitialLoadingEquipment, isLoadingBookings, isLoadingEquipment, loadBookings, loadEquipment, refreshEquipment, removeBooking, removeBookingItemsByEquipmentId, removeEquipment, retryBookings, retryEquipment, syncBooking, syncEquipment],
  );

  return <EquipmentContext.Provider value={value}>{children}</EquipmentContext.Provider>;
}

export function useEquipment() {
  const context = useContext(EquipmentContext);

  if (!context) {
    throw new Error("useEquipment must be used within an EquipmentProvider");
  }

  return context;
}
