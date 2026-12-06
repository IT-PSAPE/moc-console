import type { PublicEquipmentKit } from '@moc/types/equipment'
import { moc } from '@/lib/moc-client'
import { workspaceId } from '@/lib/workspace'

export function fetchPublicEquipmentKits(): Promise<PublicEquipmentKit[]> {
  return moc.publicSubmissions.listEquipmentKits(workspaceId)
}
