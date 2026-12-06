import { CommandMenu } from '@moc/ui/components/overlays/command-menu'
import { useSearch } from './search-context'
import { SearchMenuBody } from './search-menu-body'

export function SearchMenu() {
    const { state, actions } = useSearch()

    return (
        <CommandMenu.Root open={state.isMenuOpen} onOpenChange={actions.setMenuOpen} label="Search">
            <SearchMenuBody />
        </CommandMenu.Root>
    )
}
