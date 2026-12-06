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

type DetailLinkProps = Omit<ResponsiveDetailActionProps, 'onActivate'>

// Only the phone layout navigates to a full page, so only it follows the current location.
// The desktop layout opens the split pane and must not re-render on every URL change.
function DetailCardLink({ children, className, mobileHref }: DetailLinkProps) {
    const link = useResponsiveDetailLink(mobileHref)
    return <InteractiveSurface.CardLink render={<Link {...link} />} className={className}>{children}</InteractiveSurface.CardLink>
}

function ResponsiveDetailCardAction({ children, className, mobileHref, onActivate }: ResponsiveDetailActionProps) {
    const isLandscape = useIsLandscape()

    if (isLandscape) return <DetailCardLink className={className} mobileHref={mobileHref}>{children}</DetailCardLink>

    return <InteractiveSurface.Card className={className} onClick={onActivate} data-detail-trigger={mobileHref}>{children}</InteractiveSurface.Card>
}

export const ResponsiveDetailAction = { Card: ResponsiveDetailCardAction }
