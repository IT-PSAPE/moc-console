import { CommandMenu } from '@moc/ui/components/overlays/command-menu'
import { Button } from '@moc/ui/components/controls/button'
import { Label } from '@moc/ui/components/display/text'
import { useRef } from 'react'
import { SearchResultRow } from './search-result-row'
import type { SearchResult } from './search-types'
import { useSearchMenu } from './use-search-menu'

function renderResult(result: SearchResult) {
    return <SearchResultRow key={result.id} result={result} />
}

export function SearchMenuBody() {
    const inputRef = useRef<HTMLInputElement>(null)
    const { state, actions } = useSearchMenu(focusInput)

    function focusInput(): void {
        inputRef.current?.focus()
    }

    const empty = state.canRetry ? (
        <>
            <Label.sm className="block">{state.emptyMessage}</Label.sm>
            <Button className="mt-3" variant="secondary" onClick={actions.retryLookup}>Retry</Button>
        </>
    ) : state.emptyMessage

    return (
        <CommandMenu.Body groups={state.groups} query={state.query} onQueryChange={actions.setQuery} onSelect={actions.select}>
            <CommandMenu.Input ref={inputRef} placeholder="Search records and pages" onKeyDown={actions.handleInputKeyDown} />
            <Label.sm role="status" className="sr-only">{state.lookupAnnouncement}</Label.sm>
            <CommandMenu.List empty={empty}>{renderResult}</CommandMenu.List>
        </CommandMenu.Body>
    )
}
