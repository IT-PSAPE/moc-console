import { createPath, useLocation } from 'react-router-dom'
import { resolveDetailReturn } from '@/lib/detail-return'

export function useDetailReturn(fallbackHref: string, fallbackLabel: string) {
    const { state } = useLocation()
    const href = resolveDetailReturn(state, fallbackHref)
    return { href, label: href === fallbackHref ? fallbackLabel : 'Back' }
}

export function useDetailLinkState(): { returnTo: string } {
    return { returnTo: createPath(useLocation()) }
}

export function useResponsiveDetailLink(href: string, trigger = href) {
    const { returnTo } = useDetailLinkState()
    return {
        to: href,
        state: { returnTo, returnFocus: trigger, focusMain: true },
        'data-detail-trigger': trigger,
    }
}
