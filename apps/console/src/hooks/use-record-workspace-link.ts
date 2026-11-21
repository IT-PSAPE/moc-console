import { useEffect } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import type { WorkspaceRecordKind } from "@moc/sdk/workspaces"
import { workspaceResourceKey } from "@/data/workspace-resource-cache"
import { moc } from "@/lib/moc-client"
import { useWorkspace } from "@/lib/workspace-context"
import { workspaceLinkParam } from "@/screens/console-routes"

const recordIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function useRecordWorkspaceLink(kind: WorkspaceRecordKind, id: string | undefined, missing: boolean) {
  const { currentWorkspaceId, workspaces } = useWorkspace()
  const { pathname, search, hash, state } = useLocation()
  const navigate = useNavigate()
  const enabled = Boolean(id && recordIdPattern.test(id) && missing && workspaces.length > 1 && !new URLSearchParams(search).has(workspaceLinkParam))
  const resolution = useQuery({
    queryKey: [...workspaceResourceKey(currentWorkspaceId, "record-workspace"), kind, id],
    queryFn: () => id ? moc.workspaces.resolveRecordWorkspace(kind, id) : Promise.resolve(null),
    enabled,
  })
  const resolvedWorkspaceId = resolution.data
  const targetWorkspace = enabled && resolvedWorkspaceId !== currentWorkspaceId
    ? workspaces.find((workspace) => workspace.id === resolvedWorkspaceId)
    : undefined

  useEffect(() => {
    if (!targetWorkspace) return
    const params = new URLSearchParams(search)
    params.set(workspaceLinkParam, targetWorkspace.id)
    void navigate({ pathname, search: params.toString(), hash }, { replace: true, state })
  }, [targetWorkspace, navigate, pathname, search, hash, state])

  const { refetch } = resolution
  function retry(): void {
    void refetch()
  }

  return {
    isLoading: enabled && (resolution.isPending || Boolean(targetWorkspace)),
    error: enabled ? resolution.error : null,
    retry,
  }
}
