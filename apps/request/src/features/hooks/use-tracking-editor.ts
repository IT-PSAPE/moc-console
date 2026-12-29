import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useBeforeUnloadWarning } from '@moc/ui/hooks/use-before-unload-warning'
import { canonicalJson } from '@moc/utils/json-value'
import { reconcileEdit, reapplyNewerEdits, resolveEditConflict, type EditConflictChoice, type EditFieldGroup } from '@moc/utils/reconcile-edit'
import { lookupTrackingCode, TrackingSubmissionError } from '@/data/tracking-submissions'
import { canRequesterModify } from '@/features/tracking-submission'
import type { TrackingResult } from '@/types/tracking'
import type { SetStateAction } from 'react'
import { getErrorMessage } from '@moc/utils/get-error-message'

type TrackingEditorOptions<Result extends TrackingResult, Data extends object> = {
  result: Result
  toData: (result: Result) => Data
  update: (result: Result, data: Data) => Promise<TrackingResult>
  validate: (data: Data, original: Result) => boolean
  onSaved: (result: TrackingResult) => void
  onRefreshed: (result: TrackingResult) => void
  onFailure?: (failure: unknown, attemptedData: Data, currentData: Data) => boolean
  fieldGroups?: readonly EditFieldGroup<Data>[]
}

type TrackingEdit<Result, Data> = {
  scope: string
  original: Result
  draft: Data
  conflicts: readonly EditFieldGroup<Data>[]
}

export type TrackingEditGuard = { isDirty: boolean; save: () => Promise<boolean> }

export function useRegisterTrackingEditGuard(isDirty: boolean, save: TrackingEditGuard['save'], register: (guard: TrackingEditGuard | null) => void): void {
  useBeforeUnloadWarning(isDirty)
  useLayoutEffect(() => {
    register({ isDirty, save })
    return () => register(null)
  }, [isDirty, save, register])
}

export function useTrackingEditor<Result extends TrackingResult, Data extends object>({ result, toData, update, validate, onSaved, onRefreshed, onFailure, fieldGroups }: TrackingEditorOptions<Result, Data>) {
  const scope = JSON.stringify([result.type, result.id, result.trackingCode])
  const [edit, setEdit] = useState<TrackingEdit<Result, Data>>(() => ({ scope, original: result, draft: toData(result), conflicts: [] }))
  const [busy, setBusy] = useState<'saving' | 'refreshing' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const [locked, setLocked] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const editRef = useRef(edit)
  const operation = useMemo(() => ({ scope, active: false, pending: false, requiresRefresh: false }), [scope])

  if (edit.scope !== scope) {
    setEdit({ scope, original: result, draft: toData(result), conflicts: [] })
    setBusy(null)
    setError(null)
    setNeedsRefresh(false)
    setLocked(false)
    setNotice(null)
  }

  useLayoutEffect(() => {
    editRef.current = edit
  }, [edit])

  useLayoutEffect(() => {
    operation.active = true
    return () => { operation.active = false }
  }, [operation])

  const replaceEdit = useCallback((next: TrackingEdit<Result, Data>): void => {
    editRef.current = next
    setEdit(next)
  }, [])

  const changeData = useCallback((next: SetStateAction<Data>): void => {
    if (!operation.active) return
    const current = editRef.current
    if (current.scope !== operation.scope) return
    replaceEdit({ ...current, draft: typeof next === 'function' ? next(current.draft) : next })
    setNotice(null)
  }, [operation, replaceEdit])

  const resolveConflict = useCallback((id: string, choice: EditConflictChoice): void => {
    if (!operation.active || operation.pending || locked) return
    const current = editRef.current
    replaceEdit({ ...current, ...resolveEditConflict(current.draft, toData(current.original), current.conflicts, id, choice) })
  }, [locked, operation, replaceEdit, toData])

  const refresh = useCallback(async (): Promise<void> => {
    if (!operation.active || operation.pending) return
    operation.pending = true
    const { original } = editRef.current
    setBusy('refreshing')
    setError(null)
    setNotice(null)
    try {
      const latest = await lookupTrackingCode(original.trackingCode)
      if (!operation.active) return
      if (!latest || latest.id !== original.id || latest.type !== original.type || latest.trackingCode !== original.trackingCode) {
        operation.requiresRefresh = true
        setLocked(true)
        setError('This submission is no longer available. Your unsaved details are kept below.')
        return
      }
      onRefreshed(latest)
      setNeedsRefresh(false)
      if (!canRequesterModify(latest)) {
        operation.requiresRefresh = true
        setLocked(true)
        setError('Changes are now closed for this submission. Your unsaved details are kept below.')
        return
      }
      const snapshot = latest as Result
      const current = editRef.current
      const reconciled = reconcileEdit(toData(original), current.draft, toData(snapshot), fieldGroups)
      replaceEdit({ ...current, original: snapshot, ...reconciled })
      operation.requiresRefresh = false
      setLocked(false)
      if (reconciled.conflicts.length === 0) setNotice('Latest saved details loaded. Your edits are kept. Review the form before saving again.')
    } catch {
      if (operation.active) setError("Couldn't load the latest details. Your edits are kept. Check your connection and try again.")
    } finally {
      operation.pending = false
      if (operation.active) setBusy(null)
    }
  }, [fieldGroups, onRefreshed, operation, replaceEdit, toData])

  const save = useCallback(async (): Promise<boolean> => {
    const current = editRef.current
    const { original, draft } = current
    if (!operation.active || current.scope !== operation.scope || operation.pending || operation.requiresRefresh || current.conflicts.length || !validate(draft, original)) return false
    operation.pending = true
    setBusy('saving')
    setError(null)
    setNotice(null)
    try {
      const saved = await update(original, draft)
      if (!operation.active) return false
      if (saved.id !== original.id || saved.type !== original.type || saved.trackingCode !== original.trackingCode) throw new Error('The update returned an unexpected submission.')
      const latestDraft = editRef.current.draft
      if (canonicalJson(latestDraft) === canonicalJson(draft)) {
        onSaved(saved)
        return true
      }
      const snapshot = saved as Result
      replaceEdit({ ...current, original: snapshot, draft: reapplyNewerEdits(draft, latestDraft, toData(snapshot), fieldGroups) })
      onRefreshed(snapshot)
      setNotice('Your submitted changes were saved. Newer edits are kept below. Review and save them when ready.')
    } catch (failure) {
      if (operation.active && !onFailure?.(failure, draft, editRef.current.draft)) {
        setError(getErrorMessage(failure, 'The submission could not be updated.'))
        if (failure instanceof TrackingSubmissionError && failure.status === 409
          && (failure.code === 'stale' || failure.code === 'locked')) {
          operation.requiresRefresh = true
          setNeedsRefresh(true)
        }
      }
    } finally {
      operation.pending = false
      if (operation.active) setBusy(null)
    }
    return false
  }, [fieldGroups, onFailure, onRefreshed, onSaved, operation, replaceEdit, toData, update, validate])

  const { original, draft: data, conflicts } = edit
  const hasConflicts = conflicts.length > 0
  const savedData = toData(original)
  return {
    state: { original, data, savedData, conflicts, isDirty: hasConflicts || canonicalJson(savedData) !== canonicalJson(data), saving: busy === 'saving', refreshing: busy === 'refreshing', error, notice, canRefresh: needsRefresh || locked, saveDisabled: busy !== null || needsRefresh || locked || hasConflicts, canResolve: !locked && busy === null },
    actions: { setData: changeData, save, refresh, resolveConflict },
  }
}
