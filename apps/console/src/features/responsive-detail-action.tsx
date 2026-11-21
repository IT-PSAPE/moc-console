import type { MouseEventHandler, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { InteractiveSurface } from '@moc/ui/components/controls/interactive-surface'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { useResponsiveDetailLink } from '@/hooks/use-detail-return'

type ResponsiveDetailActionProps = {
    children: ReactNode
    className?: string
    mobileHref: string
    onActivate: MouseEventHandler<HTMLButtonElement>
}

function ResponsiveDetailActionRoot({ children, className, mobileHref, onActivate }: ResponsiveDetailActionProps) {
    const isLandscape = useIsLandscape()
    const link = useResponsiveDetailLink(mobileHref)

    if (isLandscape) {
        return (
            <InteractiveSurface.Link render={<Link {...link} />} className={className}>
                {children}
            </InteractiveSurface.Link>
        )
    }

    return (
        <InteractiveSurface className={className} onClick={onActivate} data-detail-trigger={mobileHref}>
            {children}
        </InteractiveSurface>
    )
}

function ResponsiveDetailCardAction({ children, className, mobileHref, onActivate }: ResponsiveDetailActionProps) {
    const isLandscape = useIsLandscape()
    const link = useResponsiveDetailLink(mobileHref)

    if (isLandscape) {
        return <InteractiveSurface.CardLink render={<Link {...link} />} className={className}>{children}</InteractiveSurface.CardLink>
    }

    return <InteractiveSurface.Card className={className} onClick={onActivate} data-detail-trigger={mobileHref}>{children}</InteractiveSurface.Card>
}

export const ResponsiveDetailAction = Object.assign(ResponsiveDetailActionRoot, {
    Card: ResponsiveDetailCardAction,
})
