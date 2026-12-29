import { useState, useCallback, useRef, useEffect, useLayoutEffect } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router-dom'
import { deleteTrackedSubmission, lookupTrackingCode, TrackingSubmissionError } from '@/data/tracking-submissions'
import type { TrackingResult } from '@/types/tracking'
import type { TrackingEditGuard } from './use-tracking-editor'
import { canRequesterModify } from '@/features/tracking-submission'
import { removeRecentSubmission, renameRecentSubmission } from '@/data/recent-submissions'
import { getErrorMessage } from '@moc/utils/get-error-message'

type Continuation = () => Promise<void> | void

type DeleteRecovery = 'refreshing' | 'retry' | 'review' | 'missing'
const deletedNotice = 'The submission has been deleted.'

function normalizeCode(code: string): string {
  return code.trim().toUpperCase()
}

export function useTrackingLookup(initialTrackingCode = '') {
  const initialLookupCode = normalizeCode(initialTrackingCode)
  const [code, setCodeValue] = useState(initialLookupCode)
  const [result, setResult] = useState<TrackingResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lookupMissVersion, setLookupMissVersion] = useState<number | null>(null)
  const [lookupCode, setLookupCode] = useState<string | null>(null)
  const [editingVersion, setEditingVersion] = useState<number | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleteRecovery, setDeleteRecovery] = useState<DeleteRecovery | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pendingChange, setPendingChange] = useState<Continuation | null>(null)
  const [savingChange, setSavingChange] = useState(false)
  const editorGuard = useRef<TrackingEditGuard | null>(null)
  const pendingSave = useRef(false)
  const currentInputCode = useRef(initialLookupCode)
  const requestVersion = useRef(0)
  const pendingDelete = useRef<number | null>(null)
  const needsDeleteRefresh = deleteRecovery === 'refreshing' || deleteRecovery === 'retry'
  const canModify = result !== null && canRequesterModify(result)

  const shouldBlock = useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => (
    editorGuard.current?.isDirty === true && currentLocation.pathname !== nextLocation.pathname
  ), [])
  const blocker = useBlocker(shouldBlock)
  const latestBlocker = useRef(blocker)
  const changePending = pendingChange !== null || blocker.state === 'blocked'

  useLayoutEffect(() => {
    latestBlocker.current = blocker
  }, [blocker])

  const normalizedCode = normalizeCode(code)
  const searchPending = loading && normalizedCode === lookupCode
  const searchDisabled = !normalizedCode || searchPending

  function setCode(value: string): void {
    const nextCode = normalizeCode(value)
    if (nextCode !== currentInputCode.current) {
      setError(null)
      setLookupMissVersion(null)
    }
    currentInputCode.current = nextCode
    setCodeValue(value)
  }

  const findSubmission = useCallback(async (submittedCode: string): Promise<void> => {
    const currentRequest = ++requestVersion.current
    setLoading(true)
    setError(null)
    setLookupMissVersion(null)
    setResult(null)
    setEditingVersion(null)
    setDeleteOpen(false)
    setDeleting(false)
    setDeleteError(null)
    setDeleteRecovery(null)
    setNotice(null)
    setLookupCode(submittedCode)

    function isCurrentLookup(): boolean {
      return currentRequest === requestVersion.current && submittedCode === currentInputCode.current
    }

    try {
      const data = await lookupTrackingCode(submittedCode)
      if (!isCurrentLookup()) return
      if (data) {
        setResult(data)
      } else {
        setLookupMissVersion(currentRequest)
      }
    } catch (err) {
      if (!isCurrentLookup()) return
      setError(getErrorMessage(err, "Couldn't look up tracking code"))
    } finally {
      if (currentRequest === requestVersion.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!initialLookupCode) return
    let active = true
    queueMicrotask(() => {
      if (active && requestVersion.current === 0 && currentInputCode.current === initialLookupCode) {
        void findSubmission(initialLookupCode)
      }
    })
    return () => { active = false }
  }, [findSubmission, initialLookupCode])

  const registerEditorGuard = useCallback((guard: TrackingEditGuard | null): void => {
    editorGuard.current = guard
  }, [])

  async function requestChange(next: Continuation): Promise<void> {
    if (changePending || pendingSave.current) return
    if (editorGuard.current?.isDirty) {
      setPendingChange(() => next)
    } else {
      await next()
    }
  }

  async function lookup(): Promise<void> {
    if (searchDisabled) return
    await requestChange(() => findSubmission(normalizedCode))
  }

  async function lookupRecent(recentCode: string): Promise<void> {
    if (changePending || pendingSave.current) return
    setCode(recentCode)
    await requestChange(() => findSubmission(normalizeCode(recentCode)))
  }

  async function settleChange(proceed: boolean): Promise<void> {
    setPendingChange(null)
    const blockedRoute = latestBlocker.current
    if (blockedRoute.state === 'blocked') {
      if (proceed) blockedRoute.proceed()
      else blockedRoute.reset()
    } else if (proceed) {
      await pendingChange?.()
    }
  }

  async function saveAndContinue(): Promise<void> {
    const guard = editorGuard.current
    if (!changePending || pendingSave.current) return
    pendingSave.current = true
    setSavingChange(true)
    try {
      const saved = !guard || await guard.save()
      await settleChange(saved)
    } finally {
      pendingSave.current = false
      setSavingChange(false)
    }
  }

  function discardAndContinue(): void {
    if (!changePending || pendingSave.current) return
    void settleChange(true)
  }

  function cancelChange(): void {
    if (!pendingSave.current) void settleChange(false)
  }

  function beginEdit() {
    if (!canModify || needsDeleteRefresh) return
    setEditingVersion(++requestVersion.current)
    setDeleteRecovery(null)
    setNotice(null)
  }

  function closeEditor(): void {
    requestVersion.current += 1
    setEditingVersion(null)
  }

  function cancelEdit(): void {
    void requestChange(closeEditor)
  }

  function handleSaved(submission: TrackingResult) {
    if (editingVersion === null || editingVersion !== requestVersion.current) return
    requestVersion.current += 1
    setResult(submission)
    setEditingVersion(null)
    setNotice("Your changes have been saved.")
    renameRecentSubmission(submission.trackingCode, submission.title)
  }

  function handleRefreshed(submission: TrackingResult) {
    if (editingVersion === null || editingVersion !== requestVersion.current) return
    setResult(submission)
  }

  function openDelete() {
    if (!canModify || needsDeleteRefresh) return
    setDeleteError(null)
    setNotice(null)
    setDeleteOpen(true)
  }

  function closeDelete() {
    if (pendingDelete.current === requestVersion.current) return
    setDeleteOpen(false)
  }

  function showMissingSubmission(): void {
    setResult(null)
    setDeleteOpen(false)
    setDeleteRecovery('missing')
  }

  async function refreshAfterDeleteConflict(original: TrackingResult, currentRequest: number): Promise<void> {
    setDeleteRecovery('refreshing')
    try {
      const latest = await lookupTrackingCode(original.trackingCode)
      if (currentRequest !== requestVersion.current) return
      if (!latest || latest.id !== original.id || latest.type !== original.type) {
        showMissingSubmission()
      } else if (!canRequesterModify(latest)) {
        setResult(latest)
        setDeleteRecovery(null)
      } else if (latest.updatedAt === original.updatedAt) {
        setDeleteRecovery('retry')
      } else {
        setResult(latest)
        setDeleteRecovery('review')
      }
    } catch {
      if (currentRequest === requestVersion.current) setDeleteRecovery('retry')
    }
  }

  async function retryDeleteRefresh(): Promise<void> {
    if (!result || deleteRecovery !== 'retry' || pendingDelete.current === requestVersion.current) return
    const currentRequest = requestVersion.current
    pendingDelete.current = currentRequest
    try {
      await refreshAfterDeleteConflict(result, currentRequest)
    } finally {
      if (pendingDelete.current === currentRequest) pendingDelete.current = null
    }
  }

  async function remove(): Promise<void> {
    if (!result || !deleteOpen || !canModify || needsDeleteRefresh || pendingDelete.current === requestVersion.current) return
    const currentRequest = requestVersion.current
    pendingDelete.current = currentRequest
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteTrackedSubmission(result)
      removeRecentSubmission(result.trackingCode)
      if (currentRequest !== requestVersion.current) return
      setResult(null)
      setEditingVersion(null)
      setDeleteOpen(false)
      setDeleteRecovery(null)
      setNotice(deletedNotice)
    } catch (err) {
      if (currentRequest !== requestVersion.current) return
      if (err instanceof TrackingSubmissionError && err.status === 409) {
        setDeleteOpen(false)
        await refreshAfterDeleteConflict(result, currentRequest)
      } else if (err instanceof TrackingSubmissionError && err.status === 404) {
        showMissingSubmission()
      } else {
        setDeleteError(getErrorMessage(err, "Couldn't delete the submission"))
      }
    } finally {
      if (pendingDelete.current === currentRequest) pendingDelete.current = null
      if (currentRequest === requestVersion.current) setDeleting(false)
    }
  }

  return {
    state: { code, result, loading, error, lookupMissVersion, searchPending, searchDisabled, changePending, savingChange, editing: editingVersion !== null, deleteOpen, deleting, deleteError, deleteRecovery, deletionSucceeded: notice === deletedNotice, needsDeleteRefresh, notice, canModify },
    actions: { setCode, lookup, lookupRecent, beginEdit, cancelEdit, handleSaved, handleRefreshed, openDelete, closeDelete, remove, retryDeleteRefresh, registerEditorGuard, saveAndContinue, discardAndContinue, cancelChange },
  }
}
