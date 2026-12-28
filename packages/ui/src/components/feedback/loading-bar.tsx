import { cn } from '@moc/utils/cn'
import type { HTMLAttributes } from 'react'
import { DelayedVisibility } from './delayed-visibility'

type LoadingBarProps = HTMLAttributes<HTMLDivElement> & { label: string }

/** A hairline along the top edge of a region whose next content is on its way. A quick load never shows it. */
export function LoadingBar({ className, label, ...props }: LoadingBarProps) {
    return (
        <DelayedVisibility>
            <div role="progressbar" aria-label={label} className={cn('pointer-events-none absolute inset-x-0 top-0 h-0.5 origin-left animate-advance bg-brand_solid', className)} {...props} />
        </DelayedVisibility>
    )
}
