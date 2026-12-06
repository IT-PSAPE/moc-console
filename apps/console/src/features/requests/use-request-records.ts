import { createRequestRecordsReader } from '@/data/request-query-cache'
import { notifyManager, useQueryClient } from '@tanstack/react-query'
import type { Request } from '@moc/types/requests'
import { useCallback, useMemo, useSyncExternalStore } from 'react'

export function useRequestRecords(workspaceId: string | null, active: Request[], archived: Request[]): Record<string, Request> {
  const client = useQueryClient()
  const readRecords = useMemo(() => createRequestRecordsReader(client, workspaceId, active, archived), [client, workspaceId, active, archived])
  const subscribe = useCallback((onChange: () => void): (() => void) => {
    const scheduledChange = notifyManager.batchCalls(onChange)
    return client.getQueryCache().subscribe((event) => {
      const key = event.query.queryKey
      if ((event.type === 'added' || event.type === 'removed' || event.type === 'updated') && key[0] === 'workspace' && key[1] === workspaceId && key[2] === 'requests' && key[3] === 'detail') scheduledChange()
    })
  }, [client, workspaceId])
  return useSyncExternalStore(subscribe, readRecords, readRecords)
}
