import { moc } from "@/lib/moc-client"
import type { PublicBroadcast } from "@moc/types/broadcast/broadcast"

export function fetchPublicBroadcast(slug: string): Promise<PublicBroadcast | null> {
  return moc.broadcasts.getPublicBySlug(slug)
}

export function fetchBroadcastById(id: string): Promise<PublicBroadcast | null> {
  return moc.broadcasts.getPublicById(id)
}
