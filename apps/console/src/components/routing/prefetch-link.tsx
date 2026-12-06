import type { ComponentProps, FocusEvent, PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { prefetchRoute } from '@/lib/route-prefetch'

type PrefetchLinkProps = Omit<ComponentProps<typeof Link>, 'to'> & { to: string }

/** A router link that starts downloading its destination's screen on hover or keyboard focus. */
export function PrefetchLink({ to, onFocus, onPointerEnter, ...props }: PrefetchLinkProps) {
    function handleFocus(event: FocusEvent<HTMLAnchorElement>) {
        prefetchRoute(to)
        onFocus?.(event)
    }

    function handlePointerEnter(event: PointerEvent<HTMLAnchorElement>) {
        prefetchRoute(to)
        onPointerEnter?.(event)
    }

    return <Link to={to} onFocus={handleFocus} onPointerEnter={handlePointerEnter} {...props} />
}
