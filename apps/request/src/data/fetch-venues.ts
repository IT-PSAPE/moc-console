import { moc } from '@/lib/moc-client'
import { workspaceId } from '@/lib/workspace'
import type { PublicVenueCatalog } from '@moc/sdk'

export async function fetchPublicVenueCatalog(): Promise<PublicVenueCatalog> {
  return moc.publicSubmissions.getVenueCatalog(workspaceId)
}
