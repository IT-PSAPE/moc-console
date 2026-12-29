import { Toast as BaseToast } from '@base-ui/react/toast'
import { cn } from '@moc/utils/cn'
import { Label, Paragraph } from '../display/text'
import { WarningCircle, CheckCircle, Info as InfoCircle, Lightbulb as LightBulb, Warning as WarningTriangle, X as Xmark } from '../../icons'
import { Button } from '../controls/button'
import { Spinner } from './spinner'
import type { FeedbackVariant } from './alert'
import type { ToastData } from './feedback-types'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'

// ─── Variant Icons ──────────────────────────────────────────────────

const variantIcons: Record<FeedbackVariant, ReactNode> = {
    error: <WarningCircle className="size-4" />,
    warning: <WarningTriangle className="size-4" />,
    success: <CheckCircle className="size-4" />,
    info: <InfoCircle className="size-4" />,
    feature: <LightBulb className="size-4" />,
}

const variantIconColorMap: Record<FeedbackVariant, string> = {
    error: 'text-error',
    warning: 'text-utility-yellow-700',
    success: 'text-success',
    info: 'text-utility-blue-700',
    feature: 'text-utility-purple-700',
}

// ─── Component ──────────────────────────────────────────────────────

type ToastProps = {
    toast: BaseToast.Root.ToastObject<ToastData>
}

export function Toast({ toast }: ToastProps) {
    const { close } = BaseToast.useToastManager<ToastData>()
    const variant = toast.data?.variant ?? 'info'
    const dismissible = toast.data?.dismissible ?? true
    const isSingleLine = !toast.description && !toast.data?.action && !toast.actionProps
    const actionPending = toast.data?.actionPending ?? false

    function dismissToastOnEscape(event: ReactKeyboardEvent<HTMLDivElement>): void {
        if (event.key !== 'Escape') return
        if (event.nativeEvent.isComposing) {
            event.stopPropagation()
            return
        }
        const target = event.target
        const nestedDialog = target instanceof Element ? target.closest('[role="dialog"], [role="alertdialog"], dialog') : null
        if (nestedDialog && nestedDialog !== event.currentTarget) return
        event.preventDefault()
        event.stopPropagation()
        if (dismissible) close(toast.id)
        else event.currentTarget.parentElement?.focus({ preventScroll: true })
    }

    return (
        <BaseToast.Root
            toast={toast}
            onKeyDownCapture={dismissToastOnEscape}
            swipeDirection={dismissible ? ['right', 'left'] : []}
            className={cn(
                'pointer-events-auto relative w-full shrink-0 rounded-xl border border-secondary bg-primary shadow-lg outline-none',
                '[transform:translateX(var(--toast-swipe-movement-x))] transition-[transform,translate,scale,opacity] duration-slow ease-enter data-[swiping]:duration-0',
                'data-[starting-style]:translate-y-4 data-[starting-style]:scale-96 data-[starting-style]:opacity-0',
                'data-[ending-style]:scale-96 data-[ending-style]:opacity-0 data-[ending-style]:duration-fast data-[ending-style]:ease-exit',
            )}
        >
            <BaseToast.Content className={cn('flex gap-3 p-3', isSingleLine ? 'items-center' : 'items-start')}>
                <span className={cn('shrink-0', !isSingleLine && 'mt-0.5', variantIconColorMap[variant])}>{variantIcons[variant]}</span>
                <div className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    <BaseToast.Title render={<Label.sm className="text-primary" />} />
                    {toast.description ? <BaseToast.Description render={<Paragraph.sm className="mt-0.5 text-tertiary" />} /> : null}
                    {toast.data?.action || toast.actionProps ? (
                        <div className="mt-2">
                            {toast.data?.action ?? <BaseToast.Action render={<Button variant="secondary" size="sm" aria-disabled={actionPending || undefined} aria-busy={actionPending || undefined} icon={actionPending ? <Spinner size="sm" /> : undefined} />} />}
                        </div>
                    ) : null}
                </div>
                {dismissible ? (
                    <BaseToast.Close aria-hidden={false} render={<Button.Icon aria-label="Dismiss" icon={<Xmark />} variant="ghost" size="sm" />} />
                ) : null}
            </BaseToast.Content>
        </BaseToast.Root>
    )
}
