import { MocApiError } from '@moc/sdk/error'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { getErrorMessage } from '@moc/utils/get-error-message'
import { useState, type ComponentProps } from 'react'
import type { ConfirmationDialog } from '@moc/ui/components/overlays/confirmation-dialog'
import type { useExclusiveTask } from './use-exclusive-task'

type VersionedRecord = { id: string; updatedAt?: string }
type DeleteFailure = { message: string; needsRefresh: boolean; forbidden?: boolean }
type Confirmation<T> = { scope: string; target: T; expectedUpdatedAt?: string; failure?: DeleteFailure }

type ObservedDeleteOptions<T extends VersionedRecord> = {
  scope: string
  label: string
  description: string
  canDelete: boolean
  operation: ReturnType<typeof useExclusiveTask>
  remove: (target: T, expectedUpdatedAt: string, signal: AbortSignal) => Promise<void>
  refresh: (target: T, signal: AbortSignal) => Promise<boolean>
}

export function useObservedDelete<T extends VersionedRecord>({ scope, label, description, canDelete, operation, remove, refresh }: ObservedDeleteOptions<T>) {
  const [confirmation, setConfirmation] = useState<Confirmation<T> | null>(null)
  const { toast } = useFeedback()
  const current = confirmation?.scope === scope ? confirmation : null
  if (confirmation && !current) setConfirmation(null)
  const isPending = operation.state.isPending
  const needsRefresh = !!current && (!current.expectedUpdatedAt || current.failure?.needsRefresh === true)
  const permissionLost = !!current && current.failure?.forbidden === true

  function open(target: T): void {
    if (canDelete && !isPending && !current) setConfirmation({ scope, target, expectedUpdatedAt: target.updatedAt })
  }

  function onOpenChange(nextOpen: boolean): void {
    if (!nextOpen && !isPending) setConfirmation(null)
  }

  async function onConfirm(): Promise<void> {
    if (!current || !canDelete || permissionLost) return
    const { target, expectedUpdatedAt } = current
    await operation.actions.run(async signal => {
      try {
        if (needsRefresh || !expectedUpdatedAt) {
          const exists = await refresh(target, signal)
          if (signal.aborted) return
          if (exists) {
            toast({ title: 'Latest details loaded', description: 'Review the details, then open Delete again to confirm.', variant: 'success' })
          } else {
            toast({ title: `The ${label} is no longer available`, variant: 'warning' })
          }
        } else {
          await remove(target, expectedUpdatedAt, signal)
          if (signal.aborted) return
        }
        setConfirmation(null)
      } catch (error) {
        if (signal.aborted) return
        const apiError = error instanceof MocApiError ? error : undefined
        const stale = apiError?.code === 'stale_delete' || apiError?.status === 404
        const fallback = needsRefresh ? 'The latest details could not be loaded.' : `The ${label} could not be deleted.`
        const message = (apiError?.status === 404 && !needsRefresh)
          ? `The ${label} could not be found. Refresh to update this view.`
          : getErrorMessage(error, fallback)
        setConfirmation({ ...current, failure: { message, needsRefresh: needsRefresh || stale, forbidden: apiError?.status === 403 } })
      }
    })
  }

  const dialog: ComponentProps<typeof ConfirmationDialog> = {
    open: current !== null,
    title: `Delete ${label}?`,
    description,
    confirmLabel: needsRefresh ? 'Refresh details' : `Delete ${label}`,
    confirmVariant: needsRefresh ? 'secondary' : 'danger',
    confirmDisabled: !canDelete || permissionLost,
    errorText: current?.failure?.message ?? (needsRefresh ? 'Refresh and review the latest details before deleting.' : undefined),
    isConfirming: isPending,
    onConfirm,
    onOpenChange,
  }

  return { dialog, open }
}
