import type { PublicEquipmentKit, RequestedEquipmentQuantities } from "@moc/types/equipment";
import type { PublicVenue, PublicVenueEvent, VenueRecurrence } from "@moc/types/venues";
import type { MocTransport } from "./transport";

export type PublicVenueCatalog = { venues: PublicVenue[]; timeZone: string };

export type PublicRequestCategory = { value: string; label: string; description?: string | null };
export type PublicVenueAvailability = {
  venueId: string;
  venueName: string;
  slotStart: string;
  slotEnd: string;
  available: boolean;
  timeZone: string;
};

export type PublicRequestInput = {
  title: string;
  category: string;
  dueDate: string;
  requestedBy: string;
  who: string;
  what: string;
  whenText: string;
  whereText: string;
  why: string;
  how: string;
  flow: string | null;
};

export type PublicBookingInput = {
  title: string;
  /** @deprecated Retained for replaying legacy submission receipts. Omit for new requests. */
  equipmentIds?: string[];
  bookedBy: string;
  checkedOutAt: string;
  expectedReturnAt: string;
  requestedEquipment: string[];
  /** Quantity per requested label; omitted labels mean one. */
  requestedEquipmentQuantities?: RequestedEquipmentQuantities;
  otherEquipment: string | null;
};

export type PublicVenueBookingInput = {
  venueId: string;
  requestedBy: string;
  slotStarts: string[];
  eventId: string | null;
  eventOther: string | null;
  recurrence: VenueRecurrence | null;
};

export type PublicSubmissionCreated = { id: string; trackingCode: string; title?: string; detailsChanged?: boolean };
export type PublicBookingCreated = { bookingId: string; trackingCode: string; title: string; detailsChanged?: boolean };
export type PublicVenueBookingCreated = { id: string; trackingCode: string; title: string; startsAt: string; endsAt: string; detailsChanged?: boolean };

export type PublicSubmissionErrorCode = "stale" | "locked" | "venue_slot_conflict";

export class PublicSubmissionApiError extends Error {
  readonly status: number;
  readonly code: PublicSubmissionErrorCode | null;

  constructor(message: string, status: number, code: PublicSubmissionErrorCode | null = null) {
    super(message);
    this.name = "PublicSubmissionApiError";
    this.status = status;
    this.code = code;
  }
}

type TrackingResponse<T> = { submission: T };
type TrackingInput = Record<string, unknown>;
type TrackingError = { error?: unknown; code?: unknown };

function readTrackingErrorCode(code: unknown): PublicSubmissionErrorCode | null {
  return code === "stale" || code === "locked" || code === "venue_slot_conflict" ? code : null;
}

export function createPublicSubmissionsClient(transport: MocTransport) {
  function publicCall<T>(operation: string, workspaceId: string, input: Record<string, unknown> = {}): Promise<T> {
    return transport.call("publicSubmissions", operation, { ...input, workspaceId }, workspaceId);
  }

  return {
    listRequestCategories(workspaceId: string): Promise<PublicRequestCategory[]> {
      return publicCall("listRequestCategories", workspaceId);
    },
    listEquipmentKits(workspaceId: string): Promise<PublicEquipmentKit[]> {
      return publicCall("listEquipmentKits", workspaceId);
    },
    listVenues(workspaceId: string): Promise<PublicVenue[]> {
      return publicCall("listVenues", workspaceId);
    },
    getVenueCatalog(workspaceId: string): Promise<PublicVenueCatalog> {
      return publicCall("getVenueCatalog", workspaceId);
    },
    listVenueEvents(workspaceId: string): Promise<PublicVenueEvent[]> {
      return publicCall("listVenueEvents", workspaceId);
    },
    getVenueAvailability(workspaceId: string, venueId: string, date: string): Promise<PublicVenueAvailability[]> {
      return publicCall("getVenueAvailability", workspaceId, { venueId, date });
    },
    submitRequest(workspaceId: string, data: PublicRequestInput, submissionId?: string): Promise<PublicSubmissionCreated> {
      return publicCall("submitRequest", workspaceId, { data, ...(submissionId === undefined ? {} : { submissionId }) });
    },
    submitBooking(workspaceId: string, data: PublicBookingInput, submissionId?: string): Promise<PublicBookingCreated> {
      return publicCall("submitBooking", workspaceId, { data, ...(submissionId === undefined ? {} : { submissionId }) });
    },
    submitVenueBooking(workspaceId: string, data: PublicVenueBookingInput, submissionId?: string): Promise<PublicVenueBookingCreated> {
      return publicCall("submitVenueBooking", workspaceId, { data, ...(submissionId === undefined ? {} : { submissionId }) });
    },
    lookupTracking<T>(trackingCode: string): Promise<T | null> {
      return requestTracking<T>(transport, "POST", { trackingCode: trackingCode.trim().toUpperCase() }, true);
    },
    updateTracking<T>(input: TrackingInput): Promise<T> {
      return requestTracking<T>(transport, "PATCH", input, false).then((result) => result as T);
    },
    deleteTracking(input: TrackingInput): Promise<void> {
      return requestTracking<void>(transport, "DELETE", input, false).then(() => undefined);
    },
    notifyCreated(kind: "request" | "booking" | "venue-booking", id: string, trackingCode: string): void {
      const field = kind === "venue-booking" ? "venue_booking_id" : kind === "booking" ? "booking_id" : "request_id";
      void transport.request<void>(`/api/notify/${kind}`, {
        method: "POST",
        keepalive: true,
        json: { [field]: id, tracking_code: trackingCode },
      }).catch(() => undefined);
    },
  };
}

async function requestTracking<T>(transport: MocTransport, method: "POST" | "PATCH" | "DELETE", input: TrackingInput, lookup: boolean): Promise<T | null> {
  const response = await transport.request<Response>("/api/public/submissions", { method, json: input, responseType: "response" });
  if (lookup && response.status === 404) return null;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = typeof body === "object" && body !== null ? body as TrackingError : null;
    const fallback = method === "POST" ? "The submission could not be loaded." : method === "DELETE" ? "The submission could not be deleted." : "The submission could not be updated.";
    throw new PublicSubmissionApiError(typeof error?.error === "string" ? error.error : fallback, response.status, readTrackingErrorCode(error?.code));
  }
  if (method === "DELETE") return null;
  const result = typeof body === "object" && body !== null ? body as TrackingResponse<T> : null;
  if (!result || !("submission" in result)) throw new PublicSubmissionApiError("The API returned an invalid response.", response.status);
  return result.submission;
}

export type PublicSubmissionsClient = ReturnType<typeof createPublicSubmissionsClient>;
