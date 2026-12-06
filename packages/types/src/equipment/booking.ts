import type { EquipmentCategory } from "./category.js";
import type { RequestedEquipmentQuantities } from "./requested-equipment.js";

export type BookingStatus = "booked" | "checked_out" | "returned" | "archived";

export type BookingFulfillmentLine = {
  /** Requested label, or an empty string for the requester's free-text equipment. */
  target: string;
  requested: number;
  allocated: number;
};

export type BookingItem = {
  id: string;
  equipmentId: string;
  equipmentName: string;
  serialNumber?: string;
  equipmentCategory: EquipmentCategory;
  equipmentThumbnail: string | null;
  substitution?: string | null;
  unavailableForCheckout?: boolean;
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
  /** Quantity per requested label; a missing label means one. */
  requestedEquipmentQuantities?: RequestedEquipmentQuantities;
  otherEquipment?: string | null;
  /** Shortages accepted at checkout. Historical records may have no snapshot. */
  handoverShortages?: BookingFulfillmentLine[] | null;
  items: BookingItem[];
  createdAt: string;
  /** Server version for conflict-safe staff edits. Older cached records reload before saving. */
  updatedAt?: string;
};
