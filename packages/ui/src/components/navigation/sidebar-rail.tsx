import type { ComponentProps } from 'react'
import { cn } from '@moc/utils/cn'
import { SelectionMarker } from '../controls/selection-marker'

export function SidebarRail({ children, className, ...props }: ComponentProps<'nav'>) {
    return <nav aria-label="Main navigation" className={cn('isolate flex w-sidebar-collapsed shrink-0 flex-col items-center gap-1 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]', className)} {...props}><SelectionMarker.Group>{children}</SelectionMarker.Group></nav>
}
