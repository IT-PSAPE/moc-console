import { Autocomplete } from '@base-ui/react/autocomplete'
import type { ReactNode } from 'react'
import { useCommandMenuBody } from './command-menu-context'

type CommandMenuItemProps<Item> = {
    children: ReactNode
    item: Item
}

export function CommandMenuItem<Item>({ children, item }: CommandMenuItemProps<Item>) {
    const { actions } = useCommandMenuBody()

    function handleClick() {
        actions.select(item as never)
    }

    return (
        <Autocomplete.Item
            value={item}
            onClick={handleClick}
            className="flex min-h-control cursor-pointer items-center gap-2.5 rounded-md px-2.5 outline-none select-none data-[highlighted]:bg-secondary landscape:min-h-control-lg"
        >
            {children}
        </Autocomplete.Item>
    )
}
