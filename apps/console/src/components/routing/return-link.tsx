import type { ComponentProps, MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { navigationHistory } from '@/lib/navigation-history'

type ReturnLinkProps = Omit<ComponentProps<typeof Link>, 'to'> & { to: string }

/**
 * A link back to where the reader came from. When that page is behind them it
 * goes back through history, so its scroll position returns and the device's
 * back button does not lead into this page again. Otherwise it is a plain link.
 */
export function ReturnLink({ to, onClick, ...props }: ReturnLinkProps) {
    const navigate = useNavigate()

    function handleClick(event: MouseEvent<HTMLAnchorElement>) {
        onClick?.(event)
        const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
        if (event.defaultPrevented || opensElsewhere) return
        const steps = navigationHistory.stepsBackTo(to)
        if (steps === null) return
        event.preventDefault()
        void navigate(steps)
    }

    return <Link to={to} onClick={handleClick} {...props} />
}
