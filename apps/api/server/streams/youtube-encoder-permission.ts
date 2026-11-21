import { WorkspaceAccessError, requireWorkspacePermission } from "../workspace-access.js"

export async function canRevealYouTubeEncoder(userId: string, workspaceId: string, authorize: typeof requireWorkspacePermission): Promise<boolean> {
  try { await authorize(userId, workspaceId, "can_create"); return true }
  catch (error) { if (error instanceof WorkspaceAccessError) return false; throw error }
}

export function redactYouTubeEncoderDetails(body: Uint8Array): Uint8Array {
  const parsed = JSON.parse(Buffer.from(body).toString("utf8")) as { items?: Array<{ cdn?: Record<string, unknown> }> }
  for (const item of parsed.items ?? []) if (item.cdn) delete item.cdn.ingestionInfo
  return new Uint8Array(Buffer.from(JSON.stringify(parsed)))
}
