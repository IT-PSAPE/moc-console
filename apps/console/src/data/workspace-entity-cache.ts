import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from './workspace-cache-scope'
import { getWorkspaceResourceState, invalidateWorkspaceResource, reconcileWorkspaceEntityData, setWorkspaceDetailData, updateWorkspaceResourceData } from './workspace-resource-cache'

export function publishWorkspaceEntity<T extends { id: string }>(scope: WorkspaceCacheScope, resource: string, entity: T): T | null | undefined {
  if (!isCurrentWorkspaceCacheScope(scope)) return undefined
  const accepted = reconcileWorkspaceEntityData(scope.workspaceId, resource, entity)
  if (!accepted) return null
  setWorkspaceDetailData(scope.workspaceId, resource, accepted.id, accepted)
  updateWorkspaceResourceData<T[]>(scope.workspaceId, resource, current => current?.some(item => item.id === accepted.id)
    ? current.map(item => item.id === accepted.id ? accepted : item)
    : current && [accepted, ...current])
  if (!getWorkspaceResourceState(scope.workspaceId, resource).isLoaded) invalidateWorkspaceResource(scope.workspaceId, resource)
  return accepted
}

export function removeWorkspaceEntity(scope: WorkspaceCacheScope, resource: string, id: string): void {
  if (!isCurrentWorkspaceCacheScope(scope)) return
  setWorkspaceDetailData(scope.workspaceId, resource, id, null)
  updateWorkspaceResourceData<Array<{ id: string }>>(scope.workspaceId, resource, current => current?.filter(item => item.id !== id))
  if (!getWorkspaceResourceState(scope.workspaceId, resource).isLoaded) invalidateWorkspaceResource(scope.workspaceId, resource)
}

export function invalidateWorkspaceScope(scope: WorkspaceCacheScope, resource: string): void {
  if (isCurrentWorkspaceCacheScope(scope)) invalidateWorkspaceResource(scope.workspaceId, resource)
}
