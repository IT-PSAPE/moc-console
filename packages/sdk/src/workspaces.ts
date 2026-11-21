import type { Workspace, WorkspaceMembership } from "@moc/types/workspace"
import type { MocTransport } from "./transport"

export type WorkspaceDirectory = {
  workspaces: Workspace[]
  memberships: WorkspaceMembership[]
}

export type WorkspaceUpdate = {
  name?: string
  slug?: string
  description?: string | null
}

export type WorkspaceRecordKind = "request" | "equipment" | "booking" | "checklist" | "venue-booking"

export function createWorkspacesClient(transport: MocTransport) {
  return {
    directory: () => transport.call<WorkspaceDirectory>("workspaces", "directory"),
    resolveRecordWorkspace: (kind: WorkspaceRecordKind, id: string) =>
      transport.call<string | null>("workspaces", "resolveRecordWorkspace", { kind, id }),
    update: (workspaceId: string, updates: WorkspaceUpdate) =>
      transport.call<Workspace>("workspaces", "update", updates, workspaceId),
  }
}
