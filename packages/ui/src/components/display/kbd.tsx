import { cn } from '@moc/utils/cn'
import type { HTMLAttributes } from 'react'

// A keyboard key or shortcut hint. Same metrics as Badge, in monospace.
export function Kbd({ children, className, ...props }: HTMLAttributes<HTMLElement>) {
    return (
        <kbd className={cn('inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-md border border-secondary bg-primary px-1.5 font-mono text-xs leading-4 font-medium text-tertiary', className)} {...props}>
            {children}
        </kbd>
    )
}
