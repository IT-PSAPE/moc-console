import { useCallback, useEffect, useMemo, useState } from "react"
import { postTelegramMiniApp } from "@/data/telegram-mini-app"
import type { MiniAppChecklistDetail, MiniAppDetail } from "@moc/notifications"

type UseChecklistToggleOptions = {
  initData: string
  detail: MiniAppChecklistDetail
  setDetail: (detail: MiniAppDetail) => void
}
type ItemIntent = { id: string; checked: boolean }

function withPendingItems(detail: MiniAppChecklistDetail, intents: readonly ItemIntent[]): MiniAppChecklistDetail {
  const pending = new Map(intents.map(item => [item.id, item.checked]))
  return { ...detail, sections: detail.sections.map(section => ({ ...section, items: section.items.map(item => pending.get(item.id) === undefined ? item : { ...item, checked: pending.get(item.id) === true }) })) }
}

/** Order server snapshots while keeping every queued checkbox intent visible. */
export function useChecklistToggle({ initData, detail, setDetail }: UseChecklistToggleOptions) {
  const checklistId = detail.id
  const scope = useMemo(() => ({ initData, checklistId, active: true, base: null as MiniAppChecklistDetail | null, queue: [] as ItemIntent[], promise: null as Promise<void> | null }), [checklistId, initData])
  const [, setRevision] = useState(0)
  const [failure, setFailure] = useState<{ scope: typeof scope; message: string } | null>(null)
  useEffect(() => { scope.active = true; return () => { scope.active = false } }, [scope])
  useEffect(() => { if (!scope.queue.length) scope.base = detail }, [detail, scope])

  const publish = useCallback(() => {
    if (!scope.active || !scope.base) return
    setDetail(withPendingItems(scope.base, scope.queue))
    setRevision(current => current + 1)
  }, [scope, setDetail])

  const flush = useCallback((): Promise<void> => {
    if (scope.promise) return scope.promise
    scope.promise = Promise.resolve().then(async () => {
      try {
        while (scope.active && scope.queue.length) {
          const intent = scope.queue[0]
          const response = await postTelegramMiniApp({ op: "checklist.toggle", initData, checklistId, itemId: intent.id, checked: intent.checked })
          if (!scope.active) return
          if (response.ok && response.detail.kind === "checklist" && response.detail.id === checklistId) {
            scope.base = response.detail
          } else {
            // A failed response can follow a committed toggle. Read authority before
            // the next item rather than restoring a whole captured checklist.
            const refreshed = await postTelegramMiniApp({ op: "view", initData, target: { kind: "checklist", id: checklistId } })
            if (!scope.active) return
            if (refreshed.ok && refreshed.detail.kind === "checklist" && refreshed.detail.id === checklistId) scope.base = refreshed.detail
            setFailure({ scope, message: response.ok ? "The saved checklist could not be read. Try again." : response.message })
          }
          scope.queue.shift()
          publish()
        }
      } finally {
        scope.promise = null
        if (scope.active) setRevision(current => current + 1)
      }
    })
    return scope.promise
  }, [checklistId, initData, publish, scope])

  const toggle = useCallback((itemId: string, checked: boolean): Promise<void> => {
    if (!scope.active || scope.queue.some(item => item.id === itemId)) return Promise.resolve()
    const item = detail.sections.flatMap(section => section.items).find(candidate => candidate.id === itemId)
    if (!item?.canToggle) return Promise.resolve()
    scope.base ??= detail
    setFailure(null)
    scope.queue.push({ id: itemId, checked })
    publish()
    return flush()
  }, [detail, flush, publish, scope])

  const pendingItemIds = new Set(scope.queue.map(item => item.id))
  return { state: { pendingItemIds, lastError: failure?.scope === scope ? failure.message : null }, actions: { toggle }, meta: {} }
}
