import type { EquipmentKit, PublicEquipmentKit } from '@moc/types/equipment'
import { MocApiError } from '@moc/sdk/error'
import { moc } from '@/lib/moc-client'

export function fetchEquipmentKits(workspaceId: string): Promise<EquipmentKit[]> {
  return moc.equipmentKits.list(workspaceId)
}

export function createEquipmentKit(kit: PublicEquipmentKit, workspaceId: string): Promise<EquipmentKit> {
  return moc.equipmentKits.create(kit, workspaceId)
}

export function updateEquipmentKit(kit: EquipmentKit, workspaceId: string): Promise<EquipmentKit> {
  return moc.equipmentKits.update(kit, workspaceId)
}

export async function deleteEquipmentKit(kit: EquipmentKit, workspaceId: string): Promise<void> {
  try {
    await moc.equipmentKits.delete(kit.id, kit.updatedAt, workspaceId)
  } catch (error) {
    if (!(error instanceof MocApiError && error.code === 'not_found')) throw error
  }
}
