import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@moc/utils/cn'
import { Button } from '../controls/button'
import { TooltipLabel } from '../overlays/tooltip-label'
import { collapsingButtonClassName } from './collapsing-button-class-name'

type CollapsingActionButtonProps = Omit<ComponentProps<typeof Button>, 'aria-label' | 'children'> & {
    icon: ReactNode
    /** Visible text on wide layouts; it becomes the accessible name and tooltip when the button collapses to its icon. */
    label: string
}

// A page's create action: a labelled button that collapses to an icon button
// (with a tooltip) when the header container or the viewport is narrow.
export function CollapsingActionButton({ label, className, ...props }: CollapsingActionButtonProps) {
    return (
        <TooltipLabel label={label}>
            <Button aria-label={label} className={cn(collapsingButtonClassName, className)} {...props}>{label}</Button>
        </TooltipLabel>
    )
}
