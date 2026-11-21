import { workspaceResourceKey } from "@/data/workspace-resource-cache"
import { compareEntityVersions, reconcileEntityData } from "@/data/entity-cache-version"
import { useQuery, useQueryClient, type QueryState } from "@tanstack/react-query"
import { useCallback, useSyncExternalStore } from "react"
import { consoleQueryPolicy } from "@/lib/console-query-policy"
import { useWorkspace } from "@/lib/workspace-context"
import type { WorkspaceRecordKind } from "@moc/sdk/workspaces"
import { useRecordWorkspaceLink } from "./use-record-workspace-link"
import { useWorkspaceCacheScope } from "./use-workspace-cache-lifecycle"

type WorkspaceDetailOptions<T> = {
  fetcher: (id: string, workspaceId: string) => Promise<T | undefined>
  id: string | undefined
  workspaceId: string | null
  resource: string
  collectionResource?: string
}

export function useWorkspaceDetail<T extends { id: string }>({ fetcher, id, workspaceId: requestedWorkspaceId, resource, collectionResource = resource }: WorkspaceDetailOptions<T>) {
  const workspaceId = useWorkspaceCacheScope(requestedWorkspaceId)?.workspaceId ?? null
  const queryClient = useQueryClient()
  const readCollection = useCallback((): QueryState<readonly T[]> | undefined => queryClient.getQueryState(workspaceResourceKey(workspaceId, collectionResource)), [queryClient, workspaceId, collectionResource])
  const subscribeToCollection = useCallback((onChange: () => void): (() => void) => {
    return queryClient.getQueryCache().subscribe((event) => {
      const key = event.query.queryKey
      if (key.length === 3 && key[0] === 'workspace' && key[1] === workspaceId && key[2] === collectionResource) onChange()
    })
  }, [queryClient, workspaceId, collectionResource])
  const collection = useSyncExternalStore(subscribeToCollection, readCollection, readCollection)
  const initialData = id && workspaceId ? collection?.data?.find((item) => item.id === id) : undefined
  const queryKey = [...workspaceResourceKey(workspaceId, resource), "detail", id]
  // Seeding must preserve the collection's age and explicit invalidations.
  const initialDataUpdatedAt = collection?.isInvalidated ? 0 : collection?.dataUpdatedAt
  const query = useQuery({
    ...consoleQueryPolicy(resource),
    queryKey,
    queryFn: async () => {
      if (!id || !workspaceId) throw new Error("Select an item and workspace")
      const fetched = await fetcher(id, workspaceId) ?? null
      return reconcileEntityData(queryClient.getQueryData<T | null>(queryKey), fetched)
    },
    enabled: Boolean(id && workspaceId),
    initialData,
    initialDataUpdatedAt,
  })
  const { refetch } = query
  const retry = useCallback(() => { void refetch() }, [refetch])
  // A collection write clock also advances when an unrelated entity changes.
  // Only this entity's server version can supersede an existing detail value.
  const collectionIsNewer = initialData !== undefined && query.data !== null
    && (query.data === undefined || compareEntityVersions(initialData, query.data) > 0
      || (compareEntityVersions(initialData, query.data) === 0 && queryClient.getQueryState(queryKey)?.isInvalidated))
  const data = collectionIsNewer ? initialData : query.data
  const hasData = data !== undefined
  return {
    data: data ?? null,
    error: hasData ? null : query.error,
    refreshError: hasData ? query.error : null,
    isLoading: Boolean(id && workspaceId) && !hasData && query.isPending,
    retry,
  }
}

export function useSharedWorkspaceDetail<T extends { id: string }>(kind: WorkspaceRecordKind, options: Omit<WorkspaceDetailOptions<T>, "workspaceId">) {
  const { currentWorkspaceId, role } = useWorkspace()
  const workspaceId = role?.can_read === false ? null : currentWorkspaceId
  const detail = useWorkspaceDetail({ ...options, workspaceId })
  const link = useRecordWorkspaceLink(kind, options.id, !detail.data && !detail.error && !detail.isLoading)
  return {
    ...detail,
    isLoading: detail.isLoading || link.isLoading,
    error: detail.error ?? link.error,
    retry: link.error ? link.retry : detail.retry,
  }
}
