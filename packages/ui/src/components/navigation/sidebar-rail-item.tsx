import type { ComponentProps } from 'react'
import { TooltipLabel } from '../overlays/tooltip-label'
import { SidebarRailButton } from './sidebar-rail-button'

type SidebarRailItemProps = ComponentProps<typeof SidebarRailButton>

export function SidebarRailItem({ title, icon, className, ...props }: SidebarRailItemProps) {
    return (
        <TooltipLabel label={title} side="right">
            <SidebarRailButton {...props} title={title} icon={icon} className={className} />
        </TooltipLabel>
    )
}
