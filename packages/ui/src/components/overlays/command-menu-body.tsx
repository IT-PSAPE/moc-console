import { Autocomplete } from '@base-ui/react/autocomplete'
import { useMemo, type ReactNode } from 'react'
import { CommandMenuBodyContext, useCommandMenu, type CommandMenuBodyContextValue } from './command-menu-context'

export type CommandMenuGroup<Item> = { value: string; items: Item[] }

type CommandMenuBodyProps<Item extends { label: string }> = {
    children: ReactNode
    /** Results already filtered for `query`; the menu never filters them itself. */
    groups: CommandMenuGroup<Item>[]
    onQueryChange: (query: string) => void
    /** Runs when an item is chosen by click or Enter. The menu closes afterwards. */
    onSelect: (item: Item) => void
    query: string
}

// Owns the query and selection for one open menu. Items activate on click, and
// Base UI turns Enter on the highlighted item into that same click.
export function CommandMenuBody<Item extends { label: string }>({ children, groups, onQueryChange, onSelect, query }: CommandMenuBodyProps<Item>) {
    const { actions: menuActions } = useCommandMenu()
    const value = useMemo<CommandMenuBodyContextValue>(() => ({
        state: { query },
        actions: {
            select: (item: never) => {
                onSelect(item)
                menuActions.close()
            },
        },
        meta: {},
    }), [menuActions, onSelect, query])

    function handleValueChange(nextQuery: string, details: Autocomplete.Root.ChangeEventDetails) {
        if (details.reason === 'item-press') return
        onQueryChange(nextQuery)
    }

    function itemToString(item: Item): string {
        return item.label
    }

    return (
        <CommandMenuBodyContext.Provider value={value}>
            <Autocomplete.Root open inline items={groups} filter={null} autoHighlight="always" keepHighlight value={query} onValueChange={handleValueChange} itemToStringValue={itemToString}>
                {children}
            </Autocomplete.Root>
        </CommandMenuBodyContext.Provider>
    )
}
