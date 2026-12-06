import { CommandMenu } from '@moc/ui/components/overlays/command-menu'
import { Button } from '@moc/ui/components/controls/button'
import { Label } from '@moc/ui/components/display/text'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import type { RefObject } from 'react'
import { SearchResultRow } from './search-result-row'
import type { SearchResult } from './search-types'
import { useSearchMenu } from './use-search-menu'

function renderResult(result: SearchResult) {
    return <SearchResultRow key={result.id} result={result} />
}

type SearchMenuBodyProps = {
    inputRef: RefObject<HTMLInputElement | null>
}

export function SearchMenuBody({ inputRef }: SearchMenuBodyProps) {
    const { state, actions } = useSearchMenu(focusInput)

    function focusInput(): void {
        inputRef.current?.focus()
    }

    const empty = state.isTrackingLoading || state.isSearchingRecords ? (
        <div className="flex flex-col items-center gap-2">
            <Spinner size="sm" />
            <Label.sm>{state.isTrackingLoading ? 'Looking up tracking code…' : 'Searching records…'}</Label.sm>
        </div>
    ) : state.canRetry ? (
        <>
            <Label.sm className="block">{state.emptyMessage}</Label.sm>
            <Button className="mt-3" variant="secondary" onClick={actions.retryLookup}>Retry</Button>
        </>
    ) : state.emptyMessage
    const hasVisibleResults = state.groups.some(group => group.items.length > 0)

    return (
        <CommandMenu.Body groups={state.groups} query={state.query} onQueryChange={actions.setQuery} onSelect={actions.select}>
            <CommandMenu.Input ref={inputRef} placeholder="Search records and pages" onKeyDown={actions.handleInputKeyDown} />
            <Label.sm role="status" className="sr-only">{state.lookupAnnouncement}</Label.sm>
            {state.isSearchingRecords && hasVisibleResults ? <Label.xs aria-hidden="true" className="block px-4 py-1 text-tertiary">Searching records…</Label.xs> : null}
            <CommandMenu.List empty={empty}>{renderResult}</CommandMenu.List>
        </CommandMenu.Body>
    )
}
