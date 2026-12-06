import { CommandMenu } from '@moc/ui/components/overlays/command-menu'
import { useRef } from 'react'
import { useSearch } from './search-context'
import { SearchMenuBody } from './search-menu-body'

export function SearchMenu() {
    const { state, actions } = useSearch()
    const inputRef = useRef<HTMLInputElement>(null)

    return (
        <CommandMenu.Root open={state.isMenuOpen} onOpenChange={actions.setMenuOpen} label="Search" initialFocus={inputRef}>
            <SearchMenuBody inputRef={inputRef} />
        </CommandMenu.Root>
    )
}
