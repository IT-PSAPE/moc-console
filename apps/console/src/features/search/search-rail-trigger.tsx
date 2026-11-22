import { MagnifyingGlass as Search } from '@moc/ui/icons'
import { Sidebar } from '@moc/ui/components/navigation/sidebar'
import { useSearch } from './search-context'
import { modifierKeyLabel } from './shortcut-labels'

/** The search entry at the top of the desktop navigation rail; its tooltip names the shortcut. */
export function SearchRailTrigger() {
    const { actions } = useSearch()

    return <Sidebar.RailButton title={`Search (${modifierKeyLabel} K)`} aria-label="Search" aria-keyshortcuts="Control+K Meta+K" icon={<Search />} onClick={actions.openMenu} />
}
