import { replaceEqualDeep, type QueryClient } from '@tanstack/react-query'
import type { Request } from '@moc/types/requests'
import { compareEntityVersions } from './entity-cache-version'
import { workspaceResourceKey } from './workspace-resource-cache'

export function requestDetailKey(workspaceId: string | null): readonly unknown[] {
  return [...workspaceResourceKey(workspaceId, 'requests'), 'detail']
}

export function mergeRequestRecords(client: QueryClient, workspaceId: string | null, active: Request[], archived: Request[]): Record<string, Request> {
  const records: Record<string, Request> = {}
  for (const request of [...active, ...archived]) {
    const current = records[request.id]
    if (!current || compareEntityVersions(request, current) > 0) records[request.id] = request
  }
  for (const [id, request] of Object.entries(records)) {
    const detailState = client.getQueryState<Request | null>([...requestDetailKey(workspaceId), id])
    const detail = detailState?.data
    if (detail === null) delete records[id]
    else if (detail && (compareEntityVersions(detail, request) > 0 || (!detailState?.isInvalidated && compareEntityVersions(detail, request) === 0))) records[id] = detail
  }
  return records
}

export function createRequestRecordsReader(client: QueryClient, workspaceId: string | null, active: Request[], archived: Request[]): () => Record<string, Request> {
  let previousVersion: string | undefined
  let records: Record<string, Request> = {}
  return function readSnapshot(): Record<string, Request> {
    const version = client.getQueryCache().findAll({ queryKey: requestDetailKey(workspaceId) })
      .map((query) => `${query.queryHash}:${query.state.dataUpdateCount}:${query.state.isInvalidated}`).join('|')
    if (version !== previousVersion) {
      previousVersion = version
      records = replaceEqualDeep(records, mergeRequestRecords(client, workspaceId, active, archived))
    }
    return records
  }
}
