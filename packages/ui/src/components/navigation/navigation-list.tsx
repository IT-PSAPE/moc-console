import { Button as BaseButton } from '@base-ui/react/button'
import { cn } from '@moc/utils/cn'
import { cv } from '@moc/utils/cv'
import type { ComponentProps, HTMLAttributes } from 'react'
import { SelectionMarker } from '../controls/selection-marker'

type NavigationListItemTone = 'brand' | 'neutral'

const navigationListItemVariants = cv({
    base: [
        'relative inline-flex h-control landscape:h-control-lg w-full cursor-pointer items-center justify-start gap-2.5 rounded-lg px-3 label-sm',
        'touch-manipulation transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand',
        'disabled:cursor-not-allowed disabled:text-quaternary',
    ],
    variants: {
        state: {
            inactive: ['bg-transparent text-secondary hover:bg-tertiary active:bg-tertiary'],
            'active-brand': ['text-brand'],
            'active-neutral': ['text-primary'],
        },
    },
    defaultVariants: {
        state: 'inactive',
    },
})

function NavigationListRoot({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <div className={cn('isolate flex w-full flex-col gap-0.5', className)} {...props}><SelectionMarker.Group>{children}</SelectionMarker.Group></div>
}

type NavigationListItemProps = Omit<ComponentProps<typeof BaseButton>, 'className'> & {
    active?: boolean
    className?: string
    tone?: NavigationListItemTone
}

function NavigationListItem({ active = false, children, className, tone = 'neutral', ...props }: NavigationListItemProps) {
    const state = active ? (tone === 'brand' ? 'active-brand' : 'active-neutral') : 'inactive'

    return (
        <BaseButton
            className={cn(navigationListItemVariants({ state }), className)}
            {...props}
        >
            {active ? <SelectionMarker.Indicator className={cn('rounded-lg', tone === 'brand' ? 'bg-brand' : 'bg-secondary')} /> : null}
            {children}
        </BaseButton>
    )
}

export const NavigationList = {
    Item: NavigationListItem,
    Root: NavigationListRoot,
}
