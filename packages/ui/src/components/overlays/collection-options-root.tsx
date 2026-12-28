import type { ReactNode } from 'react'
import { useIsLandscape } from '../../hooks/use-is-landscape'
import { CollectionOptionsContext } from './collection-options-context'
import { Drawer } from './drawer'
import { Popover } from './popover'

type CollectionOptionsRootProps = {
    children: ReactNode
    /** Whether Reset has anything to restore. */
    hasChanges: boolean
    onReset: () => void
    title?: string
}

export function CollectionOptionsRoot({ children, hasChanges, onReset, title = 'Options' }: CollectionOptionsRootProps) {
    const isSheet = useIsLandscape()

    return (
        <CollectionOptionsContext.Provider value={{ state: { hasChanges, isSheet }, actions: { reset: onReset }, meta: { title } }}>
            {isSheet ? <Drawer mobileSide="bottom">{children}</Drawer> : <Popover placement="bottom-end">{children}</Popover>}
        </CollectionOptionsContext.Provider>
    )
}
