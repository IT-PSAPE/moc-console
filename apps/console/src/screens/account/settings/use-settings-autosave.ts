import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'
import { getWorkspaceCacheSession } from '@/data/workspace-cache-scope'

type Draft<Fields> = { scope: string; values: Partial<Fields>; versions: Partial<Record<keyof Fields, number>> }
type Options<Fields> = {
  scope: string
  saved: Fields
  persist: (patch: Partial<Fields>) => Promise<Partial<Fields>>
  onSaved: (patch: Partial<Fields>) => void
  invalidate?: () => void
  isValid?: (value: Fields[keyof Fields]) => boolean
}

/** Field patches are ordered; responses only clear the exact draft they saved. */
export function useSettingsAutosave<Fields extends object>({ scope: workspaceScope, saved, persist, onSaved, invalidate, isValid }: Options<Fields>) {
  const { session } = useWorkspaceCacheLifecycle()
  const scope = `${workspaceScope}:${session}`
  const { start, finish } = useTaskLifetime(scope)
  const draftRef = useRef<Draft<Fields>>({ scope, values: {}, versions: {} })
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const failedKeys = useRef(new Set<keyof Fields>())
  const [draft, setDraft] = useState(draftRef.current)
  const [saveError, setSaveError] = useState<Error | null>(null)
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    draftRef.current = { scope, values: {}, versions: {} }
    setDraft(draftRef.current)
    queueRef.current = Promise.resolve()
    failedKeys.current.clear()
    setSaveError(null)
    setPendingCount(0)
  }, [scope])

  const setField = useCallback(<Key extends keyof Fields>(key: Key, value: Fields[Key]): boolean => {
    const current: Draft<Fields> = draftRef.current.scope === scope ? draftRef.current : { scope, values: {}, versions: {} }
    if (value === (current.values[key] ?? saved[key])) return false
    const next = { scope, values: { ...current.values, [key]: value }, versions: { ...current.versions, [key]: (current.versions[key] ?? 0) + 1 } }
    draftRef.current = next
    setDraft(next)
    return true
  }, [saved, scope])

  const saveFields = useCallback((keys: (keyof Fields)[]): Promise<void> => {
    const current = draftRef.current
    if (!workspaceScope || current.scope !== scope) return Promise.resolve()
    const patch: Partial<Fields> = {}
    const patchKeys: (keyof Fields)[] = []
    const invalidKeys: (keyof Fields)[] = []
    for (const key of keys) {
      const value = current.values[key]
      if (value === undefined) continue
      if (isValid && !isValid(value)) {
        invalidKeys.push(key)
        continue
      }
      patch[key] = value
      patchKeys.push(key)
    }
    if (invalidKeys.length > 0) {
      const values = { ...current.values }
      for (const key of invalidKeys) {
        delete values[key]
        failedKeys.current.delete(key)
      }
      const next = { ...current, values }
      draftRef.current = next
      setDraft(next)
      if (failedKeys.current.size === 0) setSaveError(null)
    }
    if (patchKeys.length === 0) return Promise.resolve()
    const controller = start()
    if (controller.signal.aborted) return Promise.resolve()
    setPendingCount(count => count + 1)
    async function save(): Promise<void> {
      if (controller.signal.aborted) return
      try {
        const authority = await persist(patch)
        if (controller.signal.aborted || session !== getWorkspaceCacheSession()) { invalidate?.(); return }
        onSaved(authority)
        const latest = draftRef.current
        const values = { ...latest.values }
        for (const key of patchKeys) {
          failedKeys.current.delete(key)
          if (latest.versions[key] === current.versions[key]) delete values[key]
        }
        const next = { ...latest, values }
        draftRef.current = next
        setDraft(next)
        if (failedKeys.current.size === 0) setSaveError(null)
      } catch (error) {
        if (controller.signal.aborted || session !== getWorkspaceCacheSession()) { invalidate?.(); return }
        const retryKeys = patchKeys.filter(key => draftRef.current.values[key] !== undefined)
        for (const key of retryKeys) failedKeys.current.add(key)
        if (retryKeys.length > 0) setSaveError(error instanceof Error ? error : new Error('Please try again.'))
      } finally {
        finish(controller)
        if (!controller.signal.aborted && session === getWorkspaceCacheSession()) setPendingCount(count => count - 1)
      }
    }
    const operation = queueRef.current.then(save)
    queueRef.current = operation
    return operation
  }, [finish, invalidate, isValid, onSaved, persist, scope, session, start, workspaceScope])

  const saveField = useCallback((key: keyof Fields): Promise<void> => saveFields([key]), [saveFields])
  const retrySave = useCallback((): Promise<void> => saveFields([...failedKeys.current]), [saveFields])
  const values = { ...saved, ...(draft.scope === scope ? draft.values : {}) }
  return { state: { values, saveError: draft.scope === scope ? saveError : null, isSaving: draft.scope === scope && pendingCount > 0 }, actions: { setField, saveField, retrySave } }
}
