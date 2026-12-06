import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { createPath, useLocation, useNavigate } from 'react-router-dom'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { useWorkspace } from '@/lib/workspace-context'
import { useRequestTrackingLookup } from '@/features/requests/use-request-tracking-lookup'
import { buildSearchGroups } from './search-groups'
import { requestResults } from './search-results'
import type { SearchResult } from './search-types'
import { useSearchSources } from './use-search-sources'

/** Query, grouped results and the action that opens a chosen result the way a collection row would. */
export function useSearchMenu(focusInput: () => void) {
    const [query, setQuery] = useState('')
    const sources = useSearchSources()
    const { currentWorkspaceId } = useWorkspace()
    const { dismissNotification, notify } = useFeedback()
    const location = useLocation()
    const navigate = useNavigate()
    const isPhone = useIsLandscape()
    const lookup = useRequestTrackingLookup(query)
    const { isTrackingQuery, request } = lookup
    const { isLoading: sourcesLoading, hasError: sourcesError, retry: retrySources } = sources
    const groups = useMemo(() => {
        if (!isTrackingQuery) return buildSearchGroups(query, sources)
        return request ? [{ value: 'Requests', items: requestResults([request]) }] : []
    }, [query, sources, isTrackingQuery, request])

    function select(result: SearchResult) {
        const { href, phoneHref } = result.target
        navigate(isPhone && phoneHref ? phoneHref : href, { state: { returnTo: createPath(location), focusHeading: true } })
    }

    const canRetry = isTrackingQuery && Boolean(lookup.error)
    const isRecordSearch = query.trim().length > 0 && !isTrackingQuery
    const hasSourceError = isRecordSearch && sourcesError
    const isSearchingRecords = isRecordSearch && sourcesLoading
    useEffect(() => {
        if (!hasSourceError) return
        const id = notify({
            title: 'Some search results may be missing',
            description: 'One or more collections could not be searched.',
            variant: 'error',
            dedupeKey: `search-sources:${currentWorkspaceId ?? 'none'}`,
            retry: retrySources,
        })
        return () => dismissNotification(id)
    }, [currentWorkspaceId, dismissNotification, hasSourceError, notify, retrySources])
    const emptyMessage = isTrackingQuery ? lookup.message : hasSourceError ? '' : 'No results'
    const resultCount = groups.reduce((count, group) => count + group.items.length, 0)
    const lookupAnnouncement = canRetry ? 'Tracking code lookup failed. Press Enter or choose Retry.'
        : isTrackingQuery ? lookup.isLoading ? 'Looking up tracking code…' : (request ? 'One matching request' : lookup.message)
            : isSearchingRecords ? 'Searching records…'
        : hasSourceError ? 'Some search results may be missing. Retry is available in the notification area.'
                    : isRecordSearch ? resultCount > 0 ? `${resultCount} search results` : 'No search results' : ''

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
        state: { query, groups, emptyMessage, canRetry, lookupAnnouncement, isTrackingQuery, isTrackingLoading: isTrackingQuery && lookup.isLoading, isSearchingRecords },
        actions: { setQuery, select, retryLookup, handleInputKeyDown },
        meta: {},
    }
}
