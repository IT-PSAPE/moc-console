import type { Booking, BookingStatus } from "@moc/types/equipment/booking";
import type { MocTransport } from "./transport";

export function createBookingsClient(transport: MocTransport) {
  return {
    setRequest(id: string, requestId: string | null, expectedRequestId: string | null, workspaceId?: string): Promise<void> {
      return transport.call("bookings", "setRequest", { id, requestId, expectedRequestId }, workspaceId);
    },
    list(workspaceId?: string): Promise<Booking[]> {
      return transport.call("bookings", "list", undefined, workspaceId);
    },
    getById(id: string, workspaceId?: string): Promise<Booking | null> {
      return transport.call("bookings", "getById", { id }, workspaceId);
    },
    listByEquipmentId(equipmentId: string, workspaceId?: string): Promise<Booking[]> {
      return transport.call("bookings", "listByEquipmentId", { equipmentId }, workspaceId);
    },
    update(booking: Booking, workspaceId?: string): Promise<Booking> {
      return transport.call("bookings", "update", { booking }, workspaceId);
    },
    setEquipment(id: string, equipmentIds: string[], expectedEquipmentIds: string[], workspaceId?: string): Promise<Booking> {
      return transport.call("bookings", "setEquipment", { id, equipmentIds, expectedEquipmentIds }, workspaceId);
    },
    updateStatus(id: string, status: BookingStatus, expectedUpdatedAt: string, workspaceId?: string): Promise<Booking> {
      return transport.call("bookings", "updateStatus", { id, status, expectedUpdatedAt }, workspaceId);
    },
    delete(id: string, expectedUpdatedAt: string, workspaceId?: string): Promise<void> {
      return transport.call("bookings", "delete", { id, expectedUpdatedAt }, workspaceId);
    },
  };
}

export type BookingsClient = ReturnType<typeof createBookingsClient>;
