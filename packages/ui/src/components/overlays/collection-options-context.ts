import { createContext, useContext } from 'react'

export type CollectionOptionsContextValue = {
    state: { hasChanges: boolean; isSheet: boolean }
    actions: { reset: () => void }
    meta: { title: string }
}

export const CollectionOptionsContext = createContext<CollectionOptionsContextValue | null>(null)

export function useCollectionOptions(): CollectionOptionsContextValue {
    const context = useContext(CollectionOptionsContext)
    if (!context) throw new Error('CollectionOptions components must be used within CollectionOptions.Root')
    return context
}
