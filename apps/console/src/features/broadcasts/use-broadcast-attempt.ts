import { useCallback, useEffect, useMemo } from 'react'
import type { BroadcastKind } from '@moc/types/broadcast/broadcast'
import { createBroadcastAttempt, discardBroadcastAttempt, type BroadcastMutationAttempt } from '@/data/mutate-broadcasts'

export function useBroadcastAttempt(scope: string, workspaceId: string | null | undefined, kind: BroadcastKind) {
  const context = useMemo(() => ({ scope, attempt: createBroadcastAttempt(), workspaceId, kind: null as BroadcastKind | null }), [scope, workspaceId])

  useEffect(() => {
    return () => {
      if (context.workspaceId && context.kind) void discardBroadcastAttempt(context.attempt, { workspaceId: context.workspaceId, kind: context.kind })
    }
  }, [context])

  const getAttempt = useCallback((): BroadcastMutationAttempt => {
    context.kind ??= kind
    return context.attempt
  }, [context, kind])

  return getAttempt
}
