import type { ReactNode } from 'react'
import type { FeedbackVariant } from './alert'

export type ToastData = {
    variant: FeedbackVariant
    dismissible: boolean
    action?: ReactNode
    actionPending?: boolean
}

export type FeedbackAction = {
    label: string
    onClick: () => void | Promise<void>
}

export type ToastOptions = {
    title: string
    description?: string
    variant?: FeedbackVariant
    duration?: number
    dedupeKey?: string
    action?: FeedbackAction
    retry?: () => void | Promise<void>
}

export type NotificationOptions = Omit<ToastOptions, 'duration'> & {
    dismissible?: boolean
    action?: FeedbackAction
}

export type NotificationProps = Omit<ToastOptions, 'action' | 'retry' | 'dedupeKey'> & {
    action?: ReactNode
    dismissible?: boolean
    /** Called on dismissal or timeout, but not when the source unmounts. */
    onClose?: () => void
}
