import { createContext, useContext } from 'react'

export type CommandMenuContextValue = {
    state: { isOpen: boolean }
    actions: { close: () => void }
    meta: { label: string }
}

export const CommandMenuContext = createContext<CommandMenuContextValue | null>(null)

export function useCommandMenu(): CommandMenuContextValue {
    const context = useContext(CommandMenuContext)
    if (!context) throw new Error('Command menu parts must be used within CommandMenu.Root')
    return context
}

export type CommandMenuBodyContextValue = {
    state: { query: string }
    actions: { select: (item: never) => void }
    meta: Record<string, never>
}

export const CommandMenuBodyContext = createContext<CommandMenuBodyContextValue | null>(null)

export function useCommandMenuBody(): CommandMenuBodyContextValue {
    const context = useContext(CommandMenuBodyContext)
    if (!context) throw new Error('Command menu items must be used within CommandMenu.Body')
    return context
}
