import { Autocomplete } from '@base-ui/react/autocomplete'
import type { ReactNode } from 'react'
import type { CommandMenuGroup } from './command-menu-body'

type CommandMenuListProps<Item> = {
    /** Renders one result as a `CommandMenu.Item`. */
    children: (item: Item) => ReactNode
    /** Shown when no group has results. */
    empty: ReactNode
}

export function CommandMenuList<Item>({ children, empty }: CommandMenuListProps<Item>) {
    function renderGroup(group: CommandMenuGroup<Item>) {
        return (
            <Autocomplete.Group key={group.value} items={group.items} className="py-1">
                <Autocomplete.GroupLabel className="px-3 py-1 label-xs text-quaternary">{group.value}</Autocomplete.GroupLabel>
                <Autocomplete.Collection>{children as never}</Autocomplete.Collection>
            </Autocomplete.Group>
        )
    }

    return (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 [scroll-padding-block:0.25rem]">
            <Autocomplete.Empty className="px-3 py-8 text-center paragraph-sm text-tertiary empty:hidden">{empty}</Autocomplete.Empty>
            <Autocomplete.List>{renderGroup as never}</Autocomplete.List>
        </div>
    )
}
