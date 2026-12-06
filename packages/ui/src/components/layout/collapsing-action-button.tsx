import type { ComponentProps, ReactNode } from 'react'
import { TooltipLabel } from '../overlays/tooltip-label'
import { CollectionToolbar } from './collection-toolbar'

type CollapsingActionButtonProps = Omit<ComponentProps<typeof CollectionToolbar.ActionButton>, 'aria-label' | 'children'> & {
    icon: ReactNode
    /** Visible text on wide layouts; it becomes the accessible name and tooltip when the button collapses to its icon. */
    label: string
}

// A page's create action: a labelled button that collapses to an icon button
// (with a tooltip) when the header container or the viewport is narrow.
export function CollapsingActionButton({ label, ...props }: CollapsingActionButtonProps) {
    return (
        <TooltipLabel label={label}>
            <CollectionToolbar.ActionButton aria-label={label} {...props}>{label}</CollectionToolbar.ActionButton>
        </TooltipLabel>
    )
}
