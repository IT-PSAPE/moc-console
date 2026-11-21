import type { VenueBooking } from "@moc/types/venues";
import { moc } from "@/lib/moc-client";
import { notifyEntityChanged } from "./notify-event";

type ObservedBooking = Pick<VenueBooking, "id" | "updatedAt" | "workspaceId">;

async function notifyOnSuccess(command: Promise<VenueBooking>): Promise<VenueBooking> {
  const booking = await command;
  void notifyEntityChanged("venue_booking", booking.id);
  return booking;
}

export function cancelVenueBooking({ id, updatedAt, workspaceId }: ObservedBooking, reason: string): Promise<VenueBooking> {
  return notifyOnSuccess(moc.venueBookings.cancel(id, reason, updatedAt, workspaceId));
}

export function restoreVenueBooking({ id, updatedAt, workspaceId }: ObservedBooking): Promise<VenueBooking> {
  return notifyOnSuccess(moc.venueBookings.restore(id, updatedAt, workspaceId));
}

export function approveVenueBooking({ id, updatedAt, workspaceId }: ObservedBooking): Promise<VenueBooking> {
  return notifyOnSuccess(moc.venueBookings.approve(id, updatedAt, workspaceId));
}

export function rejectVenueBooking({ id, updatedAt, workspaceId }: ObservedBooking): Promise<VenueBooking> {
  return notifyOnSuccess(moc.venueBookings.reject(id, updatedAt, workspaceId));
}
