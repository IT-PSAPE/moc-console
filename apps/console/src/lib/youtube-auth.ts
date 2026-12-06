import { moc } from "@/lib/moc-client"

export async function revokeToken(workspaceId: string): Promise<void> {
  await moc.integrations.revokeYouTube(workspaceId)
}
