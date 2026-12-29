import type { MouseEvent } from 'react'
import { X } from '../../icons'
import { Page } from './page'
import { Button } from '../controls/button'

export type AppliedFilter = { label: string; onRemove: () => void }

type AppliedFiltersProps = { filters: AppliedFilter[] }

/** What is narrowing a collection, one removable chip each. Renders nothing while everything is shown. */
export function AppliedFilters({ filters }: AppliedFiltersProps) {
    if (filters.length === 0) return null

    function renderFilter({ label, onRemove }: AppliedFilter) {
        function handleRemove(event: MouseEvent<HTMLButtonElement>) {
            // The chip goes with its filter, so keyboard focus moves to a neighbour first.
            const chip = event.currentTarget
            const neighbour = chip.nextElementSibling ?? chip.previousElementSibling
            if (neighbour instanceof HTMLElement) neighbour.focus()
            onRemove()
        }

        return <Button key={label} variant="secondary" size="sm" icon={<X />} iconPosition="trailing" aria-label={`Remove filter: ${label}`} className="max-w-64 shrink-0 animate-pop-in [&>span:first-child]:truncate" onClick={handleRemove}>{label}</Button>
    }

    return <Page.Toolbar role="group" aria-label="Applied filters" className="-mt-1 overflow-x-auto pt-1 overscroll-x-contain scrollbar-hidden">{filters.map(renderFilter)}</Page.Toolbar>
}
