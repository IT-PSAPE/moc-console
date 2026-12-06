import { useMemo, useState, type KeyboardEvent } from 'react'
import { createPath, useLocation, useNavigate } from 'react-router-dom'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { useRequestTrackingLookup } from '@/features/requests/use-request-tracking-lookup'
import { buildSearchGroups } from './search-groups'
import { requestResults } from './search-results'
import type { SearchResult } from './search-types'
import { useSearchSources } from './use-search-sources'

/** Query, grouped results and the action that opens a chosen result the way a collection row would. */
export function useSearchMenu(focusInput: () => void) {
    const [query, setQuery] = useState('')
    const sources = useSearchSources()
    const location = useLocation()
    const navigate = useNavigate()
    const isPhone = useIsLandscape()
    const lookup = useRequestTrackingLookup(query)
    const { isTrackingQuery, request } = lookup
    const groups = useMemo(() => {
        if (!isTrackingQuery) return buildSearchGroups(query, sources)
        return request ? [{ value: 'Requests', items: requestResults([request]) }] : []
    }, [query, sources, isTrackingQuery, request])

    function select(result: SearchResult) {
        const { href, phoneHref } = result.target
        navigate(isPhone && phoneHref ? phoneHref : href, { state: { returnTo: createPath(location), focusMain: true } })
    }

    const canRetry = isTrackingQuery && Boolean(lookup.error)
    const emptyMessage = isTrackingQuery ? lookup.message : 'No results'
    const lookupAnnouncement = canRetry ? 'Tracking code lookup failed. Press Enter or choose Retry.'
        : isTrackingQuery ? (request ? 'One matching request' : lookup.message) : ''

    function retryLookup(): void {
        if (!canRetry) return
        focusInput()
        lookup.retry()
    }

    function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing || !canRetry) return
        event.preventDefault()
        retryLookup()
    }

    return {
        state: { query, groups, emptyMessage, canRetry, lookupAnnouncement },
        actions: { setQuery, select, retryLookup, handleInputKeyDown },
        meta: {},
    }
}
