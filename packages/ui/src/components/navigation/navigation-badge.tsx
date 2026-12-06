import { cn } from '@moc/utils/cn'
import { Badge } from '../display/badge'

type NavigationBadgeProps = {
    count: number
    className?: string
}

const maxCount = 99

/** Compact count for a navigation item. Hidden from assistive tech: the item's own label states the count. */
export function NavigationBadge({ count, className }: NavigationBadgeProps) {
    if (count <= 0) return null
    return (
        <span aria-hidden="true" data-navigation-badge="" className={cn('inline-flex shrink-0', className)}>
            <Badge label={count > maxCount ? `${maxCount}+` : String(count)} className="h-5 min-w-5 justify-center border-transparent bg-error_solid px-1 text-xs leading-none text-on-brand" />
        </span>
    )
}
