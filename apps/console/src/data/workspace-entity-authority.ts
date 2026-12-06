import type { QueryClient } from '@tanstack/react-query'
import { compareEntityVersions, reconcileEntityData } from './entity-cache-version'
import { workspaceResourceKey } from './workspace-cache-key'

type Entity = { id: string }
const entityResources = new Set(['requests', 'equipment', 'bookings', 'venue-bookings', 'streams', 'zoom-meetings', 'broadcasts', 'daily-quotes', 'checklists'])

function entities(value: unknown): Entity[] | undefined {
  return Array.isArray(value) && value.every(item => item !== null && typeof item === 'object' && typeof item.id === 'string') ? value as Entity[] : undefined
}

export function reconcileWorkspaceEntity<T extends Entity>(client: QueryClient, workspaceId: string, resource: string, data: T, collections: readonly string[] = [resource]): T | null {
  let current = client.getQueryData<T | null>([...workspaceResourceKey(workspaceId, resource), 'detail', data.id])
  if (current === null) return null
  for (const collection of collections) {
    const candidate = client.getQueryData<readonly T[]>(workspaceResourceKey(workspaceId, collection))?.find(item => item.id === data.id)
    if (candidate && (!current || compareEntityVersions(candidate, current) > 0)) current = candidate
  }
  return reconcileEntityData(current, data)
}

/** Reads preserve writes made after their snapshot began, including newly created IDs. */
export function reconcileWorkspaceCollection<T>(client: QueryClient, workspaceId: string, resource: string, data: T, observed?: T): T {
  const family = resource.split(':')[0]
  const incoming = entities(data)
  if (!entityResources.has(family) || !incoming) return data
  const current = entities(client.getQueryData(workspaceResourceKey(workspaceId, resource))) ?? []
  const before = entities(observed)
  const result: Entity[] = []
  const included = new Set<string>()
  const collections = family === 'requests' ? ['requests:active', 'requests:archived'] : [resource]
  for (const item of incoming) {
    if (before?.some(entry => entry.id === item.id) && !current.some(entry => entry.id === item.id)) continue
    const accepted = reconcileWorkspaceEntity(client, workspaceId, family, item, collections)
    included.add(item.id)
    if (accepted) result.push(accepted)
  }
  if (before) {
    for (const item of current) {
      if (included.has(item.id) || before.find(entry => entry.id === item.id) === item) continue
      const accepted = reconcileWorkspaceEntity(client, workspaceId, family, item, collections)
      if (accepted) result.push(accepted)
    }
  }
  return result as T
}
