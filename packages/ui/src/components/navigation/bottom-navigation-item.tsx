import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@moc/utils/cn'
import { Label } from '../display/text'
import { NavigationList } from './navigation-list'

type BottomNavigationItemProps = Omit<ComponentProps<typeof NavigationList.Item>, 'children' | 'tone'> & {
    icon: ReactNode
    label: string
}

export function BottomNavigationItem({ icon, label, active, className, ...props }: BottomNavigationItemProps) {
    return (
        <NavigationList.Item {...props} active={active} tone="brand" className={cn('h-full min-h-control-lg min-w-0 flex-1 flex-col justify-center gap-0.5 px-1 landscape:h-full [&_svg]:size-5', className)}>
            {icon}
            <Label.xs className="truncate max-w-full">{label}</Label.xs>
        </NavigationList.Item>
    )
}
