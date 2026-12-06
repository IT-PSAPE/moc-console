import { MAX_REQUESTED_EQUIPMENT_QUANTITY, type RequestedEquipmentQuantities } from "@moc/types/equipment";

/** Returns trimmed labels mapped to whole-number quantities, or null when the value is not valid for these labels. */
export function parseEquipmentQuantities(value: unknown, labels: readonly string[]): RequestedEquipmentQuantities | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const requested = new Set(labels.map((label) => label.trim()));
  const quantities = new Map<string, number>();
  for (const [key, quantity] of Object.entries(value)) {
    const label = key.trim();
    if (!requested.has(label) || quantities.has(label)) return null;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_REQUESTED_EQUIPMENT_QUANTITY) return null;
    quantities.set(label, quantity);
  }
  return Object.fromEntries(quantities);
}
