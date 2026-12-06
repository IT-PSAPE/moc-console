import { cn } from '@moc/utils/cn'
import type { ComponentProps, ReactNode } from 'react'
import { NavigationList } from './navigation-list'

type SidebarRailButtonProps = Omit<ComponentProps<typeof NavigationList.Item>, 'children'> & {
    title: string
    icon: ReactNode
    /** Overlaid on the icon's corner, for example a `NavigationBadge`. */
    badge?: ReactNode
}

export function SidebarRailButton({ title, icon, badge, className, 'aria-label': ariaLabel, ...props }: SidebarRailButtonProps) {
    return (
        <NavigationList.Item {...props} aria-label={ariaLabel ?? title} className={cn('relative !w-control !h-control landscape:!w-control-lg landscape:!h-control-lg shrink-0 justify-center px-0 [&_svg]:size-5', className)}>
            {icon}
            {badge && <span className="pointer-events-none absolute top-0.5 right-0.5">{badge}</span>}
        </NavigationList.Item>
    )
}
