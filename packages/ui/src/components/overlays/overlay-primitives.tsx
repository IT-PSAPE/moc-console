import { cn } from '@moc/utils/cn'
import { type HTMLAttributes, type ReactNode } from 'react'

// ─── Header ──────────────────────────────────────────────────────────

type OverlayHeaderProps = HTMLAttributes<HTMLDivElement>
export const overlayHeaderClassName = 'flex shrink-0 items-center gap-3 min-h-14 px-5 py-3 border-b border-secondary'

export function OverlayHeader({ children, className, ...props }: OverlayHeaderProps) {
    return (
        <div className={cn(overlayHeaderClassName, className)} {...props}>
            {children}
        </div>
    )
}

// ─── Content ─────────────────────────────────────────────────────────

type OverlayContentProps = HTMLAttributes<HTMLDivElement>

export function OverlayContent({ children, className, ...props }: OverlayContentProps) {
    return (
        <div className={cn('min-h-0 flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-4', className)} {...props}>
            {children}
        </div>
    )
}

// ─── Footer ──────────────────────────────────────────────────────────

export type OverlayFooterProps = HTMLAttributes<HTMLDivElement> & { feedback?: ReactNode }

export function OverlayFooter({ children, className, feedback, ...props }: OverlayFooterProps) {
    return (
        <div className={cn('shrink-0 space-y-3 border-t border-secondary px-5 py-3 landscape:pb-[max(0.75rem,env(safe-area-inset-bottom))]', className)} {...props}>
            {feedback}
            <div className="flex items-center justify-end gap-2 landscape:flex-col-reverse landscape:*:w-full">
                {children}
            </div>
        </div>
    )
}
