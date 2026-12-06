import { cn } from '@moc/utils/cn'
import type { ComponentProps, ReactNode } from 'react'
import { Indicator } from '../display/indicator'
import { NavigationList } from './navigation-list'

type SidebarRailButtonProps = Omit<ComponentProps<typeof NavigationList.Item>, 'children'> & {
    title: string
    icon: ReactNode
    hasAttention?: boolean
}

export function SidebarRailButton({ title, icon, hasAttention, className, 'aria-label': ariaLabel, ...props }: SidebarRailButtonProps) {
    return (
        <NavigationList.Item {...props} aria-label={ariaLabel ?? title} className={cn('relative !w-control !h-control landscape:!w-control-lg landscape:!h-control-lg shrink-0 justify-center px-0 [&_svg]:size-5', className)}>
            {icon}
            {hasAttention && <Indicator.Dot color="red" aria-hidden="true" className="pointer-events-none absolute top-0.5 right-0.5" />}
        </NavigationList.Item>
    )
}
