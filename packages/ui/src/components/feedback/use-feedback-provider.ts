import { Toast as BaseToast } from '@base-ui/react/toast'
import { useCallback, useMemo, useRef } from 'react'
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

export function useFeedbackProvider(): FeedbackContextValue {
    const { add, close, update } = BaseToast.useToastManager<ToastData>()
    const actionVersion = useRef(0)
    const actionVersions = useRef(new Map<string, number>())
    const pendingActions = useRef(new Map<string, number>())

    const addFeedback = useCallback(function addFeedback(options: FeedbackEntryOptions): string {
        const actionVersionId = ++actionVersion.current
        let toastId = ''

        async function handleAction(): Promise<void> {
            if (!options.action || !toastId || actionVersions.current.get(toastId) !== actionVersionId || pendingActions.current.has(toastId)) return
            pendingActions.current.set(toastId, actionVersionId)
            update(toastId, {
                actionProps: { children: options.pendingLabel ?? `${options.action.label}…`, 'aria-disabled': true, 'aria-busy': true, onClick: handleAction },
                data: { ...options.data, actionPending: true },
            })
            try {
                await options.action.onClick()
            } catch {
                // Keep the notice available when its action needs another attempt.
            }
            if (actionVersions.current.get(toastId) !== actionVersionId) return
            pendingActions.current.delete(toastId)
            update(toastId, {
                actionProps: { children: options.action.label, 'aria-disabled': undefined, 'aria-busy': undefined, onClick: handleAction },
                data: options.data,
            })
        }

        toastId = add({
            id: options.id,
            title: options.title,
            description: options.description,
            timeout: options.timeout,
            priority: options.variant === 'error' ? 'high' : 'low',
            actionProps: options.action ? { children: options.action.label, onClick: handleAction } : undefined,
            data: options.data,
            onRemove: function removeActionState(): void {
                if (actionVersions.current.get(toastId) === actionVersionId) {
                    actionVersions.current.delete(toastId)
                    pendingActions.current.delete(toastId)
                }
            },
        })
        actionVersions.current.set(toastId, actionVersionId)
        pendingActions.current.delete(toastId)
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
