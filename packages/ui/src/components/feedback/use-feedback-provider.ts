import { Toast as BaseToast } from '@base-ui/react/toast'
import { useCallback, useMemo, useRef, type ComponentPropsWithoutRef } from 'react'
import type { FeedbackContextValue } from './feedback-context'
import { feedbackDuration } from './feedback-options'
import type { FeedbackAction, NotificationOptions, ToastData, ToastOptions } from './feedback-types'

const emptyState: Record<string, never> = {}

type FeedbackEntryOptions = {
    id?: string
    title: string
    description?: string
    variant: NonNullable<ToastOptions['variant']>
    timeout: number
    data: ToastData
    action?: FeedbackAction
    pendingLabel?: string
}

type ManagedFeedbackEntry = FeedbackEntryOptions & {
    version: number
    handleAction: () => Promise<void>
}

function actionPropsFor(entry: ManagedFeedbackEntry, isPending: boolean): ComponentPropsWithoutRef<'button'> | undefined {
    if (!entry.action) return undefined

    return {
        children: isPending ? entry.pendingLabel ?? `${entry.action.label}…` : entry.action.label,
        'aria-disabled': isPending || undefined,
        'aria-busy': isPending || undefined,
        onClick: entry.handleAction,
    }
}

export function useFeedbackProvider(): FeedbackContextValue {
    const { add, close, update } = BaseToast.useToastManager<ToastData>()
    const actionVersion = useRef(0)
    const latestEntries = useRef(new Map<string, ManagedFeedbackEntry>())
    const pendingActions = useRef(new Map<string, number>())

    const addFeedback = useCallback(function addFeedback(options: FeedbackEntryOptions): string {
        const actionVersionId = ++actionVersion.current
        let toastId = ''

        async function handleAction(): Promise<void> {
            const currentEntry = latestEntries.current.get(toastId)
            if (!options.action || !toastId || currentEntry?.version !== actionVersionId || pendingActions.current.has(toastId)) return
            pendingActions.current.set(toastId, actionVersionId)
            update(toastId, {
                actionProps: actionPropsFor(currentEntry, true),
                data: { ...currentEntry.data, actionPending: true },
            })
            try {
                await options.action.onClick()
            } catch {
                // Keep the notice available when its action needs another attempt.
            }
            if (pendingActions.current.get(toastId) !== actionVersionId) return
            pendingActions.current.delete(toastId)
            const latestEntry = latestEntries.current.get(toastId)
            if (!latestEntry) return
            update(toastId, { actionProps: actionPropsFor(latestEntry, false), data: latestEntry.data })
        }

        const entry: ManagedFeedbackEntry = { ...options, version: actionVersionId, handleAction }
        const wasPending = options.id ? pendingActions.current.has(options.id) : false
        const data = wasPending && options.action ? { ...options.data, actionPending: true } : options.data
        toastId = add({
            id: options.id,
            title: options.title,
            description: options.description,
            timeout: options.timeout,
            priority: 'low',
            actionProps: actionPropsFor(entry, wasPending),
            data,
            onRemove: function removeActionState(): void {
                if (latestEntries.current.get(toastId)?.version === actionVersionId) latestEntries.current.delete(toastId)
            },
        })
        latestEntries.current.set(toastId, entry)
        return toastId
    }, [add, update])

    const toast = useCallback(function toast(options: ToastOptions): string {
        const variant = options.variant ?? 'info'
        const action = options.action ?? (options.retry ? { label: 'Retry', onClick: options.retry } : undefined)
        return addFeedback({
            id: options.dedupeKey ? `toast:${options.dedupeKey}` : undefined,
            title: options.title,
            description: options.description,
            variant,
            timeout: feedbackDuration(variant, options.duration, Boolean(action)),
            data: { dismissible: true, variant },
            action,
            pendingLabel: options.retry && !options.action ? 'Retrying…' : undefined,
        })
    }, [addFeedback])

    const notify = useCallback(function notify(options: NotificationOptions): string {
        const variant = options.variant ?? 'info'
        const action = options.action ?? (options.retry ? { label: 'Retry', onClick: options.retry } : undefined)
        return addFeedback({
            id: options.dedupeKey ? `notification:${options.dedupeKey}` : undefined,
            title: options.title,
            description: options.description,
            variant,
            timeout: 0,
            data: { dismissible: options.dismissible ?? true, variant },
            action,
            pendingLabel: options.retry && !options.action ? 'Retrying…' : undefined,
        })
    }, [addFeedback])

    return useMemo(function createValue(): FeedbackContextValue {
        return {
            state: emptyState,
            actions: { toast, notify, dismissToast: close, dismissNotification: close },
            meta: { add, close, update },
        }
    }, [add, close, notify, toast, update])
}
