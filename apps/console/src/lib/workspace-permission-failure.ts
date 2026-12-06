import type { MocApiError } from "@moc/sdk/error"
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } from "@/data/workspace-cache-scope"

type DeniedPermission = "membership" | "can_read" | "can_write" | "can_create" | "can_update" | "can_delete" | "can_manage_roles"
type WorkspacePermissionFailure = { workspaceId: string; deniedPermission: DeniedPermission | null }
type PermissionFailureListener = (failure: WorkspacePermissionFailure) => void

const listeners = new Set<PermissionFailureListener>()

export function subscribeWorkspacePermissionFailure(listener: PermissionFailureListener): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function deniedWorkspacePermission(details: unknown): DeniedPermission | null {
  if (!details || typeof details !== "object" || !("deniedWorkspacePermission" in details)) return null
  const permission = details.deniedWorkspacePermission
  switch (permission) {
    case "membership":
    case "can_read":
    case "can_write":
    case "can_create":
    case "can_update":
    case "can_delete":
    case "can_manage_roles":
      return permission
    default:
      return null
  }
}

export function observeWorkspaceRequest(workspaceId: string): (error: MocApiError) => void {
  const scope = captureWorkspaceCacheScope(workspaceId)
  return function reportFailure(error: MocApiError): void {
    if (error.status !== 403 || !isCurrentWorkspaceCacheScope(scope)) return
    const deniedPermission = error.code === "forbidden" ? deniedWorkspacePermission(error.details) : null
    for (const listener of listeners) listener({ workspaceId, deniedPermission })
  }
}
