import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@moc/utils/cn'
import { Label } from '../display/text'
import { NavigationList } from './navigation-list'

type BottomNavigationItemProps = Omit<ComponentProps<typeof NavigationList.Item>, 'children' | 'tone'> & {
    icon: ReactNode
    label: string
    /** Overlaid on the icon's corner, for example a `NavigationBadge`. */
    badge?: ReactNode
}

export function BottomNavigationItem({ icon, label, badge, active, className, ...props }: BottomNavigationItemProps) {
    return (
        <NavigationList.Item {...props} active={active} tone="brand" className={cn('relative h-full min-h-control-lg min-w-0 flex-1 flex-col justify-center gap-0.5 px-1 landscape:h-full [&_svg]:size-5', className)}>
            {icon}
            <Label.xs className="truncate max-w-full">{label}</Label.xs>
            {badge && <span className="pointer-events-none absolute top-1 left-1/2 ml-1.5">{badge}</span>}
        </NavigationList.Item>
    )
}
