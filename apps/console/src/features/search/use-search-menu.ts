import { useMemo, useState } from 'react'
import { createPath, useLocation, useNavigate } from 'react-router-dom'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import { buildSearchGroups } from './search-groups'
import type { SearchResult } from './search-types'
import { useSearchSources } from './use-search-sources'

/** Query, grouped results and the action that opens a chosen result the way a collection row would. */
export function useSearchMenu() {
    const [query, setQuery] = useState('')
    const sources = useSearchSources()
    const location = useLocation()
    const navigate = useNavigate()
    const isPhone = useIsLandscape()
    const groups = useMemo(() => buildSearchGroups(query, sources), [query, sources])

    function select(result: SearchResult) {
        const { href, phoneHref } = result.target
        navigate(isPhone && phoneHref ? phoneHref : href, { state: { returnTo: createPath(location), focusMain: true } })
    }

    return { state: { query, groups }, actions: { setQuery, select }, meta: {} }
}
