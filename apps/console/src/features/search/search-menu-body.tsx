import { CommandMenu } from '@moc/ui/components/overlays/command-menu'
import { SearchResultRow } from './search-result-row'
import type { SearchResult } from './search-types'
import { useSearchMenu } from './use-search-menu'

function renderResult(result: SearchResult) {
    return <SearchResultRow key={result.id} result={result} />
}

export function SearchMenuBody() {
    const { state, actions } = useSearchMenu()

    return (
        <CommandMenu.Body groups={state.groups} query={state.query} onQueryChange={actions.setQuery} onSelect={actions.select}>
            <CommandMenu.Input placeholder="Search records and pages" />
            <CommandMenu.List empty="No results">{renderResult}</CommandMenu.List>
        </CommandMenu.Body>
    )
}
