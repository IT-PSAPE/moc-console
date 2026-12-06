import type { SearchResult, SearchResultGroup } from './search-types'

const maxResultsPerRecordGroup = 5

function matchesQuery(result: SearchResult, tokens: readonly string[]): boolean {
    const haystack = `${result.label} ${result.detail} ${result.keywords}`.toLocaleLowerCase()
    return tokens.every(token => haystack.includes(token))
}

type SearchGroupSources = {
    /** Record groups in display order, such as requests or equipment. Shown only once the member types. */
    records: SearchResultGroup[]
    destinations: SearchResult[]
    actions: SearchResult[]
}

/**
 * Filters every source by the query and drops empty groups. An empty query lists
 * only destinations and create actions, so the menu never opens on arbitrary records.
 */
export function buildSearchGroups(query: string, { records, destinations, actions }: SearchGroupSources): SearchResultGroup[] {
    const tokens = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const filter = (results: SearchResult[]): SearchResult[] => results.filter(result => matchesQuery(result, tokens))
    const recordGroups = tokens.length === 0 ? [] : records.map(group => ({ value: group.value, items: filter(group.items).slice(0, maxResultsPerRecordGroup) }))
    const groups = [
        ...recordGroups,
        { value: 'Go to', items: filter(destinations) },
        { value: 'Create', items: filter(actions) },
    ]
    return groups.filter(group => group.items.length > 0)
}
