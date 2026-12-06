import type { VenueBooking } from "@moc/types/venues";
import type { MocTransport } from "./transport";

export function createVenueBookingsClient(transport: MocTransport) {
  return {
    setRequest(id: string, requestId: string | null, expectedRequestId: string | null, workspaceId?: string): Promise<void> {
      return transport.call("venueBookings", "setRequest", { id, requestId, expectedRequestId }, workspaceId);
    },
    list(workspaceId?: string): Promise<VenueBooking[]> {
      return transport.call("venueBookings", "list", undefined, workspaceId);
    },
    getById(id: string, workspaceId?: string): Promise<VenueBooking | null> {
      return transport.call("venueBookings", "getById", { id }, workspaceId);
    },
    cancel(id: string, reason: string, expectedUpdatedAt: string, workspaceId?: string): Promise<VenueBooking> {
      return transport.call("venueBookings", "cancel", { id, reason, expectedUpdatedAt }, workspaceId);
    },
    restore(id: string, expectedUpdatedAt: string, workspaceId?: string): Promise<VenueBooking> {
      return transport.call("venueBookings", "restore", { id, expectedUpdatedAt }, workspaceId);
    },
    approve(id: string, expectedUpdatedAt: string, workspaceId?: string): Promise<VenueBooking> {
      return transport.call("venueBookings", "approve", { id, expectedUpdatedAt }, workspaceId);
    },
    reject(id: string, expectedUpdatedAt: string, workspaceId?: string): Promise<VenueBooking> {
      return transport.call("venueBookings", "reject", { id, expectedUpdatedAt }, workspaceId);
    },
  };
}

export type VenueBookingsClient = ReturnType<typeof createVenueBookingsClient>;
