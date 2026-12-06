/** Whole-number quantity per requested equipment label. A missing label means one. */
export type RequestedEquipmentQuantities = Record<string, number>;

export type RequestedEquipmentItem = { label: string; quantity: number };

export const MAX_REQUESTED_EQUIPMENT_QUANTITY = 99;

export function listRequestedEquipment(labels: readonly string[] | undefined, quantities: RequestedEquipmentQuantities | undefined): RequestedEquipmentItem[] {
  return (labels ?? []).map((label) => ({ label, quantity: quantities?.[label] ?? 1 }));
}

export function formatRequestedEquipment(item: RequestedEquipmentItem): string {
  return item.quantity > 1 ? `${item.label} ×${item.quantity}` : item.label;
}
