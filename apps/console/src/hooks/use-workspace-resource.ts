import { getCurrentWorkspaceGeneration } from "@/data/current-workspace"
import { getWorkspaceResourceState, invalidateWorkspaceResource, loadWorkspaceResource, setWorkspaceDetailData, setWorkspaceResourceData, updateWorkspaceResourceData, workspaceResourceKey } from "@/data/workspace-resource-cache"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { reconcileWorkspaceCollection } from '@/data/workspace-entity-authority'
import { isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { invalidateWorkspaceScope, publishWorkspaceEntity, removeWorkspaceEntity } from '@/data/workspace-entity-cache'
import { consoleQueryPolicy } from "@/lib/console-query-policy"
import { useCallback } from "react"
import { useWorkspaceCacheLifecycle, useWorkspaceCacheScope } from './use-workspace-cache-lifecycle'

type WorkspaceResourceOptions<T> = {
  emptyValue: T
  fetcher: (workspaceId: string) => Promise<T>
  resource: string
  workspaceId: string | null
  enabled?: boolean
  deferInitialLoad?: boolean
  refreshWhileVisible?: boolean
}

export function useWorkspaceResource<T>({ emptyValue, fetcher, resource, workspaceId, enabled = true, deferInitialLoad = false, refreshWhileVisible }: WorkspaceResourceOptions<T>) {
  const { generation } = useWorkspaceCacheLifecycle()
  const client = useQueryClient()
  const cacheScope = useWorkspaceCacheScope(workspaceId)
  const policy = consoleQueryPolicy(resource)
  const query = useQuery({
    ...policy,
    refetchInterval: refreshWhileVisible ? 30_000 : policy.refetchInterval,
    queryKey: workspaceResourceKey(workspaceId, resource),
    queryFn: async () => {
      if (!workspaceId) throw new Error("Select a workspace")
      const observed = client.getQueryData<T>(workspaceResourceKey(workspaceId, resource))
      return reconcileWorkspaceCollection(client, workspaceId, resource, await fetcher(workspaceId), observed)
    },
    enabled: (current) => Boolean(cacheScope) && enabled && (!deferInitialLoad || current.state.data !== undefined),
    retryOnMount: false,
  })

  const load = useCallback(async (force = false): Promise<void> => {
    if (!workspaceId || !cacheScope || !isCurrentWorkspaceCacheScope(cacheScope) || getCurrentWorkspaceGeneration() !== generation) return
    try {
      await loadWorkspaceResource(workspaceId, resource, fetcher, force)
    } catch {
      // The observed query owns the error and keeps any previously loaded data visible.
    }
  }, [cacheScope, fetcher, generation, resource, workspaceId])

  const setData = useCallback((next: T): void => {
    if (!workspaceId || !cacheScope || !isCurrentWorkspaceCacheScope(cacheScope)) return
    setWorkspaceResourceData(workspaceId, resource, next, query.data)
  }, [cacheScope, resource, workspaceId, query.data])

  const updateData = useCallback((updater: (current: T) => T): void => {
    if (!workspaceId || !cacheScope || !isCurrentWorkspaceCacheScope(cacheScope)) return
    if (getWorkspaceResourceState<T>(workspaceId, resource).data === undefined) {
      invalidateWorkspaceResource(workspaceId, resource)
      return
    }
    updateWorkspaceResourceData<T>(workspaceId, resource, (current) => current === undefined ? undefined : updater(current))
  }, [cacheScope, resource, workspaceId])

  const setDetailData = useCallback(<Detail,>(id: string, data: Detail | null): void => {
    if (!workspaceId || !cacheScope || !isCurrentWorkspaceCacheScope(cacheScope)) return
    setWorkspaceDetailData(workspaceId, resource, id, data)
  }, [cacheScope, resource, workspaceId])

  const publishEntity = useCallback(<Entity extends { id: string },>(entity: Entity): Entity | null | undefined => cacheScope ? publishWorkspaceEntity(cacheScope, resource, entity) : undefined, [cacheScope, resource])
  const removeEntity = useCallback((id: string): void => { if (cacheScope) removeWorkspaceEntity(cacheScope, resource, id) }, [cacheScope, resource])
  const invalidate = useCallback((): void => { if (cacheScope) invalidateWorkspaceScope(cacheScope, resource) }, [cacheScope, resource])

  const data = cacheScope ? query.data : undefined
  return {
    data: data ?? emptyValue,
    error: cacheScope && data === undefined ? query.error : null,
    refreshError: data !== undefined ? query.error : null,
    hasData: data !== undefined,
    isLoading: Boolean(cacheScope) && enabled && query.isPending,
    isInitialLoading: Boolean(cacheScope) && enabled && query.isPending,
    isFetching: Boolean(cacheScope) && query.isFetching,
    load,
    setData,
    updateData,
    setDetailData,
    publishEntity,
    removeEntity,
    invalidate,
    cacheScope,
  }
}
