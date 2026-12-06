import type { RequestedEquipmentQuantities } from "./requested-equipment.js"

export const BOOKABLE_EQUIPMENT = [
  'Wireless Microphone',
  'Speaker',
  'Mixer',
  'Extension cable wheel',
  'HDMI cable (5m)',
  'Camera',
  'Wired Microphone',
  'Multi-plug',
  'Projector',
] as const

export type PublicEquipmentKit = {
  id: string
  name: string
  quantities: RequestedEquipmentQuantities
}

export type EquipmentKit = PublicEquipmentKit & { updatedAt: string }
