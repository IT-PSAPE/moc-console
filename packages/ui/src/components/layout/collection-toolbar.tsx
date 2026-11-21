import { cn } from '@moc/utils/cn'
import type { ComponentProps, HTMLAttributes } from 'react'
import { Button } from '../controls/button'
import { Badge } from '../display/badge'
import { SegmentedControl } from '../controls/segmented-control'
import { Page } from './page'

function CollectionToolbarRoot({ children, className, ...props }: ComponentProps<typeof Page.Toolbar>) {
    return (
        <Page.Toolbar className={cn('@container/collection-toolbar', className)} {...props}>
            {children}
        </Page.Toolbar>
    )
}

function CollectionToolbarViews({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn('w-auto landscape:w-full', className)} {...props}>
            {children}
        </div>
    )
}

function CollectionToolbarViewItem({ children, className, ...props }: ComponentProps<typeof SegmentedControl.Item>) {
    return (
        <SegmentedControl.Item className={className} {...props}>
            <span className="whitespace-nowrap @max-[36rem]/collection-toolbar:sr-only landscape:not-sr-only landscape:whitespace-nowrap">{children}</span>
        </SegmentedControl.Item>
    )
}

type CollectionToolbarActionButtonProps = ComponentProps<typeof Button> & {
    'aria-label': string
}

function CollectionToolbarActionButton({ children, className, ...props }: CollectionToolbarActionButtonProps) {
    return (
        <Button
            className={cn(
                'landscape:size-control-lg landscape:gap-0 landscape:px-0 landscape:[&>span:last-child]:sr-only',
                '@max-[36rem]/collection-toolbar:size-control @max-[36rem]/collection-toolbar:gap-0 @max-[36rem]/collection-toolbar:px-0 @max-[36rem]/collection-toolbar:[&>span:last-child]:sr-only',
                className,
            )}
            {...props}
        >
            {children}
        </Button>
    )
}

type CollectionToolbarFilterButtonProps = Omit<CollectionToolbarActionButtonProps, 'variant'> & {
    /** Number of non-default filters; the badge and accessible count appear above zero. */
    count?: number
}

function CollectionToolbarFilterButton({ children, count = 0, 'aria-label': label, ...props }: CollectionToolbarFilterButtonProps) {
    return (
        <span className="relative inline-flex">
            <CollectionToolbarActionButton variant="secondary" aria-label={label} aria-description={count > 0 ? `${count} active` : undefined} {...props}>{children}</CollectionToolbarActionButton>
            {count > 0 && <span aria-hidden="true" className="pointer-events-none absolute -top-1.5 -right-1.5"><Badge label={String(count)} className="h-4 min-w-4 justify-center border-transparent bg-brand_solid px-1 text-[10px] leading-none text-on-brand" /></span>}
        </span>
    )
}

export const CollectionToolbar = Object.assign(CollectionToolbarRoot, {
    ActionButton: CollectionToolbarActionButton,
    FilterButton: CollectionToolbarFilterButton,
    ViewItem: CollectionToolbarViewItem,
    Views: CollectionToolbarViews,
})
