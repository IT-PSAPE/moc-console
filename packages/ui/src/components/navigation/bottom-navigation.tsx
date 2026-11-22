import type { ComponentProps } from 'react'
import { cn } from '@moc/utils/cn'
import { BottomNavigationItem } from './bottom-navigation-item'
import { NavigationBadge } from './navigation-badge'

function BottomNavigationRoot({ className, ...props }: ComponentProps<'nav'>) {
    return <nav data-bottom-navigation="" className={cn('flex h-[var(--bottom-navigation-height)] shrink-0 items-center gap-1 border-t border-secondary bg-primary pt-1 pr-[max(0.5rem,env(safe-area-inset-right))] pb-[calc(0.25rem+env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]', className)} {...props} />
}

export const BottomNavigation = { Root: BottomNavigationRoot, Item: BottomNavigationItem, Badge: NavigationBadge }
