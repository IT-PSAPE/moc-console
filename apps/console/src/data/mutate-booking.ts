import type { Booking, BookingFulfillmentLine, BookingStatus } from "@moc/types/equipment/booking";
import { moc } from "@/lib/moc-client";
import { getCurrentWorkspaceId } from "./current-workspace";
import { notifyEntityChanged } from "./notify-event";
import { MocApiError } from "@moc/sdk";
import { EditableConflictError, editableFieldsMatch } from "@/utils/editable-conflict-error";

function canonicalTimestamp(value: string | null): string | null {
  if (value === null) return null;
  const fraction = /\.(\d+)(?:Z|[+-]\d{2}:\d{2})$/i.exec(value)?.[1] ?? "";
  return new Date(value).toISOString().replace(/\.\d{3}Z$/, `.${fraction.padEnd(6, "0")}Z`);
}

function bookingEditableValues(booking: Booking): Pick<Booking, "bookedBy" | "status" | "checkedOutDate" | "expectedReturnAt" | "returnedDate"> {
  return {
    bookedBy: booking.bookedBy,
    status: booking.status,
    checkedOutDate: canonicalTimestamp(booking.checkedOutDate)!,
    expectedReturnAt: canonicalTimestamp(booking.expectedReturnAt)!,
    returnedDate: canonicalTimestamp(booking.returnedDate),
  };
}

async function recoverBooking(booking: Booking, workspaceId: string, canConfirm: boolean): Promise<Booking> {
  const latest = await moc.bookings.getById(booking.id, workspaceId);
  if (!latest) throw new Error("Booking not found");
  if (canConfirm && editableFieldsMatch(bookingEditableValues(booking), bookingEditableValues(latest), [])) return latest;
  throw new EditableConflictError("This booking changed elsewhere. Latest details are loaded and your changes are kept.", latest);
}

// The API deliberately preserves the requester's title when staff update the
// booking lifecycle.
export async function updateBooking(booking: Booking): Promise<Booking> {
  const workspaceId = await getCurrentWorkspaceId();
  if (!booking.updatedAt) return recoverBooking(booking, workspaceId, false);
  try {
    return await moc.bookings.update(booking, workspaceId);
  } catch (error) {
    if (!(error instanceof MocApiError) || error.code !== "stale_booking") throw error;
    return recoverBooking(booking, workspaceId, true);
  }
}

export async function updateBookingStatus(id: string, status: BookingStatus, expectedUpdatedAt?: string): Promise<Booking> {
  if (!expectedUpdatedAt) throw new MocApiError("Reload the booking before changing its status.", { status: 409, code: "stale_booking" });
  const workspaceId = await getCurrentWorkspaceId();
  const booking = await moc.bookings.updateStatus(id, status, expectedUpdatedAt, workspaceId);
  notifyEntityChanged("booking", id);
  return booking;
}

export function deleteBooking(id: string, expectedUpdatedAt: string, workspaceId: string): Promise<void> {
  return moc.bookings.delete(id, expectedUpdatedAt, workspaceId);
}

export async function setBookingEquipment(id: string, equipmentIds: string[], expectedEquipmentIds: string[], workspaceId: string): Promise<Booking> {
  const booking = await moc.bookings.setEquipment(id, equipmentIds, expectedEquipmentIds, workspaceId);
  notifyEntityChanged("booking", id);
  return booking;
}

export async function setBookingSubstitution(id: string, itemId: string, target: string | null, expectedUpdatedAt: string, workspaceId: string): Promise<Booking> {
  const booking = await moc.bookings.setSubstitution(id, itemId, target, expectedUpdatedAt, workspaceId);
  notifyEntityChanged("booking", id);
  return booking;
}

export async function approvePartialCheckout(id: string, expectedUpdatedAt: string, shortages: BookingFulfillmentLine[], workspaceId: string): Promise<Booking> {
  const booking = await moc.bookings.approvePartialCheckout(id, expectedUpdatedAt, shortages, workspaceId);
  notifyEntityChanged("booking", id);
  return booking;
}
