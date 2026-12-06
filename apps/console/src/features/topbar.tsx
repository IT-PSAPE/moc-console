import { createContext, useCallback, useContext, useState, type HTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// ─── TopBar action slot (portal-based) ─────────────────

type TopBarSlotContextValue = {
    node: HTMLDivElement | null
    setNode: (node: HTMLDivElement | null) => void
}

const TopBarSlotContext = createContext<TopBarSlotContextValue>({ node: null, setNode: () => { } })

export function TopBarProvider({ children }: { children: ReactNode }) {
    const [node, setNode] = useState<HTMLDivElement | null>(null)
    return <TopBarSlotContext value={{ node, setNode }}>{children}</TopBarSlotContext>
}

export function TopBarActions({ children }: { children: ReactNode }) {
    const { node } = useContext(TopBarSlotContext)
    if (!node) return null
    return createPortal(children, node)
}

// ─── TopBar ────────────────────────────────────────────

type TopBarProps = HTMLAttributes<HTMLDivElement> & {
    /** Shown after the page's action slot, at the end of the bar. */
    trailing?: ReactNode
}

export function TopBar({ children, trailing }: TopBarProps) {
    const { setNode } = useContext(TopBarSlotContext)
    const slotRef = useCallback((el: HTMLDivElement | null) => setNode(el), [setNode])

    return (
        <header
            className="flex min-h-header shrink-0 items-center gap-2 border-b border-secondary py-1.5 pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] landscape:pt-[calc(0.375rem+env(safe-area-inset-top))] [&:not(:has([data-topbar-actions]:not(:empty)))]:hidden landscape:[&:not(:has([data-topbar-actions]:not(:empty)))]:flex"
        >
            {children}
            <div data-topbar-actions ref={slotRef} className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 landscape:has-[>button]:min-w-control-lg landscape:[&_button:has(svg)]:min-w-control-lg landscape:[&_button:has(svg)>.label-sm]:sr-only" />
            {trailing}
        </header>
    )
}
