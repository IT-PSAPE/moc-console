import { MagnifyingGlass as Search } from '@moc/ui/icons'
import { Button } from '@moc/ui/components/controls/button'
import { useSearch } from './search-context'

/** The icon-only search button shown in the phone header. */
export function SearchIconTrigger() {
    const { actions } = useSearch()

    return <Button.Icon variant="ghost" icon={<Search />} aria-label="Search" onClick={actions.openMenu} />
}
