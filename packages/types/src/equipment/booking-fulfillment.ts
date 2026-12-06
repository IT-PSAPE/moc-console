import type { Booking, BookingFulfillmentLine, BookingItem } from "./booking.js";
import { listRequestedEquipment } from "./requested-equipment.js";

export function getFulfillmentLabel(target: string): string {
  return target || "Other equipment";
}

export function formatBookingShortages(shortages: readonly BookingFulfillmentLine[]): string {
  return shortages.map(({ target, requested, allocated }) => `${requested - allocated} × ${getFulfillmentLabel(target)}`).join(", ");
}

export function getBookingFulfillment(booking: Pick<Booking, "requestedEquipment" | "requestedEquipmentQuantities" | "otherEquipment" | "items">): {
  lines: BookingFulfillmentLine[];
  shortages: BookingFulfillmentLine[];
  shortageCount: number;
  unavailableCount: number;
  availableSubstitutes: BookingItem[];
} {
  const lines = listRequestedEquipment(booking.requestedEquipment, booking.requestedEquipmentQuantities)
    .filter(({ label }) => label.trim())
    .map(({ label, quantity }) => ({ target: label, requested: quantity, allocated: 0 }));
  if (booking.otherEquipment?.trim()) lines.push({ target: "", requested: 1, allocated: 0 });

  let unavailableCount = 0;
  const availableSubstitutes: BookingItem[] = [];
  // Keep deliberate substitutions credited before choosing spare equipment.
  const assigned = booking.items.filter(item => item.substitution != null);
  const unassigned = booking.items.filter(item => item.substitution == null);
  for (const item of [...assigned, ...unassigned]) {
    if (item.unavailableForCheckout) { unavailableCount += 1; continue; }
    const name = item.equipmentName.trim().toLowerCase();
    const line = item.substitution != null
      ? lines.find(({ target }) => target === item.substitution)
      : lines.find(({ target }) => target !== "" && target.trim().toLowerCase() === name);
    if (item.substitution == null && (!line || line.allocated >= line.requested)) availableSubstitutes.push(item);
    if (line) line.allocated += 1;
  }

  const shortages = lines.filter(({ allocated, requested }) => allocated < requested);
  const shortageCount = shortages.reduce((total, { requested, allocated }) => total + requested - allocated, 0);
  return { lines, shortages, shortageCount, unavailableCount, availableSubstitutes };
}
