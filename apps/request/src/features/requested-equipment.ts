import { MAX_REQUESTED_EQUIPMENT_QUANTITY, type RequestedEquipmentQuantities } from '@moc/types/equipment'
import type { BookingFormData } from '@/types/booking'

type EquipmentSelection = Pick<BookingFormData, 'requestedEquipment' | 'requestedEquipmentQuantities'>

function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(Math.max(Math.trunc(value), 0), MAX_REQUESTED_EQUIPMENT_QUANTITY)
}

/** One whole-number quantity per requested label; labels without a stored quantity count as one. */
export function normalizeEquipmentQuantities(labels: readonly string[], quantities: Readonly<Record<string, unknown>> | undefined): RequestedEquipmentQuantities {
  const normalized: RequestedEquipmentQuantities = {}
  for (const label of labels) {
    const stored = quantities?.[label]
    normalized[label] = typeof stored === 'number' && clampQuantity(stored) > 0 ? clampQuantity(stored) : 1
  }
  return normalized
}

export function getEquipmentQuantity(selection: EquipmentSelection, label: string): number {
  return selection.requestedEquipment.includes(label) ? normalizeEquipmentQuantities([label], selection.requestedEquipmentQuantities)[label] : 0
}

/** A quantity of zero removes the equipment type from the request. */
export function setEquipmentQuantity<Data extends EquipmentSelection>(data: Data, label: string, quantity: number): Data {
  const next = clampQuantity(quantity)
  const labels = data.requestedEquipment.filter((item) => item !== label)
  const quantities = normalizeEquipmentQuantities(labels, data.requestedEquipmentQuantities)
  if (next === 0) return { ...data, requestedEquipment: labels, requestedEquipmentQuantities: quantities }
  const index = data.requestedEquipment.indexOf(label)
  const ordered = index === -1 ? [...labels, label] : [...labels.slice(0, index), label, ...labels.slice(index)]
  return { ...data, requestedEquipment: ordered, requestedEquipmentQuantities: { ...quantities, [label]: next } }
}
