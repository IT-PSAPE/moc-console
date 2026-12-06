import { queryClient } from "@/lib/query-client"
import { consoleQueryPolicy } from "@/lib/console-query-policy"
import { refreshChangedItemActivity } from './item-discussion-cache'
import { reconcileEntityData } from './entity-cache-version'
import { workspaceResourceKey } from './workspace-cache-key'
import { advanceWorkspaceCacheSession, getReadableWorkspaceCacheIds, hasWorkspaceCacheReadAccess, setWorkspaceCacheReadAccess } from './workspace-cache-scope'
import { reconcileWorkspaceCollection, reconcileWorkspaceEntity } from './workspace-entity-authority'
export { workspaceResourceKey } from './workspace-cache-key'

export type WorkspaceResourceState<T> = {
  data: T | undefined
  error: Error | null
  isLoading: boolean
  isLoaded: boolean
}

const dependents: Record<string, readonly string[]> = {
  'daily-quotes': ['daily-quote'],
  'notification-settings': ['daily-quote'],
  'scheduled-messages': ['overview-messages'],
  requests: ['request-linked-records'],
  bookings: ['request-linked-records'],
  'venue-bookings': ['request-linked-records'],
  checklists: ['request-linked-records'],
  streams: ['request-linked-records'],
  'zoom-meetings': ['request-linked-records'],
  venues: ['venue-bookings', 'request-linked-records'],
  'venue-events': ['venue-bookings'],
  'telegram-groups': ['scheduled-messages'],
  users: ['members', 'users', 'scheduled-messages'],
  'member-types': ['scheduled-messages'],
}

function refreshDependents(workspaceId: string, resource: string): void {
  const family = resource.split(':')[0]
  const affected = dependents[family]
  if (!affected) return
  const filters = {
    queryKey: ['workspace', workspaceId],
    predicate: (query: { queryKey: readonly unknown[] }): boolean => {
      const candidate = query.queryKey[2]
      return typeof candidate === 'string' && candidate !== resource
        && (affected.includes(candidate.split(':')[0]) || (family === 'requests' && candidate.endsWith(':request-link')))
    },
  }
  void queryClient.cancelQueries(filters)
  void queryClient.invalidateQueries(filters)
}

function refreshDetails(queryKey: ReturnType<typeof workspaceResourceKey>): void {
  const detailKey = [...queryKey, "detail"]
  void queryClient.cancelQueries({ queryKey: detailKey })
  void queryClient.invalidateQueries({ queryKey: detailKey })
}

export function getWorkspaceResourceState<T>(workspaceId: string | null, resource: string): WorkspaceResourceState<T> {
  const state = workspaceId && hasWorkspaceCacheReadAccess(workspaceId) ? queryClient.getQueryState<T>(workspaceResourceKey(workspaceId, resource)) : undefined
  return {
    data: state?.data,
    error: state?.error ?? null,
    isLoading: state?.fetchStatus === "fetching",
    isLoaded: state?.data !== undefined,
  }
}

export async function loadWorkspaceResource<T>(workspaceId: string, resource: string, fetcher: (workspaceId: string) => Promise<T>, force = false): Promise<T> {
  if (!hasWorkspaceCacheReadAccess(workspaceId)) throw new Error("Workspace access is no longer available")
  const queryKey = workspaceResourceKey(workspaceId, resource)
  const previous = queryClient.getQueryData<T>(queryKey)
  return queryClient.fetchQuery({
    ...consoleQueryPolicy(resource),
    queryKey,
    queryFn: async () => reconcileWorkspaceCollection(queryClient, workspaceId, resource, await fetcher(workspaceId), previous),
    ...(force ? { staleTime: 0 } : {}),
  }).then((data) => {
    refreshChangedItemActivity(workspaceId, resource, previous, queryClient.getQueryData<T>(queryKey))
    return data
  })
}

export function setWorkspaceResourceData<T>(workspaceId: string, resource: string, data: T, observed?: T): void {
  if (!hasWorkspaceCacheReadAccess(workspaceId)) return
  const queryKey = workspaceResourceKey(workspaceId, resource)
  const previous = queryClient.getQueryData<T>(queryKey)
  void queryClient.cancelQueries({ queryKey, exact: true })
  queryClient.setQueryData<T>(queryKey, reconcileWorkspaceCollection(queryClient, workspaceId, resource, data, observed))
  refreshChangedItemActivity(workspaceId, resource, previous, queryClient.getQueryData<T>(queryKey))
  refreshDetails(queryKey)
  refreshDependents(workspaceId, resource)
}

export function setWorkspaceDetailData<T>(workspaceId: string, resource: string, id: string, data: T | null): void {
  if (!hasWorkspaceCacheReadAccess(workspaceId)) return
  const queryKey = [...workspaceResourceKey(workspaceId, resource), "detail", id]
  const previous = queryClient.getQueryData<T | null>(queryKey)
  void queryClient.cancelQueries({ queryKey, exact: true })
  queryClient.setQueryData<T | null>(queryKey, (current) => reconcileEntityData(current, data))
  refreshChangedItemActivity(workspaceId, resource, previous, queryClient.getQueryData<T | null>(queryKey), id)
}

export function reconcileWorkspaceEntityData<T extends { id: string }>(workspaceId: string, resource: string, data: T, collections: readonly string[] = [resource]): T | null {
  return reconcileWorkspaceEntity(queryClient, workspaceId, resource, data, collections)
}

export function updateWorkspaceResourceData<T>(workspaceId: string, resource: string, updater: (current: T | undefined) => T | undefined): void {
  if (!hasWorkspaceCacheReadAccess(workspaceId)) return
  const queryKey = workspaceResourceKey(workspaceId, resource)
  const previous = queryClient.getQueryData<T>(queryKey)
  void queryClient.cancelQueries({ queryKey, exact: true })
  queryClient.setQueryData<T>(queryKey, current => {
    const next = updater(current)
    return next === undefined ? undefined : reconcileWorkspaceCollection(queryClient, workspaceId, resource, next)
  })
  refreshChangedItemActivity(workspaceId, resource, previous, queryClient.getQueryData<T>(queryKey))
  refreshDetails(queryKey)
  refreshDependents(workspaceId, resource)
}

export function invalidateWorkspaceResource(workspaceId: string, resource: string): void {
  if (!hasWorkspaceCacheReadAccess(workspaceId)) return
  const queryKey = workspaceResourceKey(workspaceId, resource)
  void queryClient.cancelQueries({ queryKey })
  void queryClient.invalidateQueries({ queryKey })
  refreshDependents(workspaceId, resource)
}

export function evictWorkspaceResources(workspaceId: string): void {
  setWorkspaceCacheReadAccess(workspaceId, false)
  queryClient.removeQueries({ queryKey: ['workspace', workspaceId] })
}

export function reconcileWorkspaceCacheReadAccess(availableWorkspaceIds: ReadonlySet<string>): void {
  for (const workspaceId of getReadableWorkspaceCacheIds()) {
    if (!availableWorkspaceIds.has(workspaceId)) evictWorkspaceResources(workspaceId)
  }
  for (const workspaceId of availableWorkspaceIds) setWorkspaceCacheReadAccess(workspaceId, true)
}

export function clearWorkspaceResources(): void {
  // Clearing destroys pending queries too; late responses cannot reinsert old account data.
  advanceWorkspaceCacheSession()
  queryClient.clear()
}
