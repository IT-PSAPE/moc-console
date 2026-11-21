import type { EquipmentCategory } from "./category.js";

export type BookingStatus = "booked" | "checked_out" | "returned" | "archived";

export type BookingItem = {
  id: string;
  equipmentId: string;
  equipmentName: string;
  serialNumber?: string;
  equipmentCategory: EquipmentCategory;
  equipmentThumbnail: string | null;
};

export type Booking = {
  /** Explicit origin request; records may also exist independently. */
  requestId?: string | null;
  id: string;
  trackingCode: string;
  title: string;
  bookedBy: string;
  /** Scheduled checkout, including on bookings that already checked out. */
  checkedOutDate: string;
  actualCheckedOutAt?: string | null;
  expectedReturnAt: string;
  returnedDate: string | null;
  duration: string;
  status: BookingStatus;
  requestedEquipment?: string[];
  otherEquipment?: string | null;
  items: BookingItem[];
  createdAt: string;
  /** Server version for conflict-safe staff edits. Older cached records reload before saving. */
  updatedAt?: string;
};
