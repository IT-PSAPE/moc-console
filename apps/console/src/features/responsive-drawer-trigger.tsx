import type { ReactNode } from 'react'
import { InteractiveSurface } from '@moc/ui/components/controls/interactive-surface'
import { Drawer } from '@moc/ui/components/overlays/drawer'
import { PrefetchLink } from '@/components/routing/prefetch-link'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { useResponsiveDetailLink } from '@/hooks/use-detail-return'

type ResponsiveDrawerTriggerProps = {
    children: ReactNode
    className?: string
    mobileHref: string
    focusKey?: string
}

function ResponsiveDrawerTriggerRoot({ children, className, mobileHref, focusKey = mobileHref }: ResponsiveDrawerTriggerProps) {
    const isLandscape = useIsLandscape()
    const link = useResponsiveDetailLink(mobileHref, focusKey)

    if (isLandscape) {
        return (
            <InteractiveSurface.Link render={<PrefetchLink {...link} />} className={className}>
                {children}
            </InteractiveSurface.Link>
        )
    }

    return (
        <Drawer.Trigger>
            <InteractiveSurface className={className} data-detail-trigger={focusKey}>
                {children}
            </InteractiveSurface>
        </Drawer.Trigger>
    )
}

function ResponsiveDrawerCardTrigger({ children, className, mobileHref, focusKey = mobileHref }: ResponsiveDrawerTriggerProps) {
    const isLandscape = useIsLandscape()
    const link = useResponsiveDetailLink(mobileHref, focusKey)

    if (isLandscape) {
        return <InteractiveSurface.CardLink render={<PrefetchLink {...link} />} className={className}>{children}</InteractiveSurface.CardLink>
    }

    return <Drawer.Trigger><InteractiveSurface.Card className={className} data-detail-trigger={focusKey}>{children}</InteractiveSurface.Card></Drawer.Trigger>
}

export const ResponsiveDrawerTrigger = Object.assign(ResponsiveDrawerTriggerRoot, {
    Card: ResponsiveDrawerCardTrigger,
})
