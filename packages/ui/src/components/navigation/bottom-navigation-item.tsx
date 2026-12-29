import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@moc/utils/cn'
import { Label } from '../display/text'
import { Indicator } from '../display/indicator'
import { NavigationList } from './navigation-list'

type BottomNavigationItemProps = Omit<ComponentProps<typeof NavigationList.Item>, 'children' | 'tone'> & {
    icon: ReactNode
    label: string
    hasAttention?: boolean
}

export function BottomNavigationItem({ icon, label, hasAttention, active, className, ...props }: BottomNavigationItemProps) {
    return (
        <NavigationList.Item {...props} active={active} tone="brand" className={cn('h-full min-h-control-lg min-w-0 flex-1 flex-col justify-center gap-0.5 px-1 landscape:h-full [&_svg]:size-5', className)}>
            <span className="relative">
                {icon}
                {hasAttention && <Indicator.Dot color="red" aria-hidden="true" className="pointer-events-none absolute -top-0.5 -right-2" />}
            </span>
            <Label.xs className="max-w-full truncate text-inherit">{label}</Label.xs>
        </NavigationList.Item>
    )
}
