import type { ReactElement } from 'react'
import { useCollectionOptions } from './collection-options-context'
import { Drawer } from './drawer'
import { Popover } from './popover'

/** Makes its one child, a button, open the options. */
export function CollectionOptionsTrigger({ children }: { children: ReactElement }) {
    const { state } = useCollectionOptions()
    return state.isSheet ? <Drawer.Trigger>{children}</Drawer.Trigger> : <Popover.Trigger>{children}</Popover.Trigger>
}
