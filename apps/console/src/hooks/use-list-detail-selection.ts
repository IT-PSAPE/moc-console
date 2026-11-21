import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'

type ListDetailSelectionOptions = {
    /** Search parameter that holds the selected record id. */
    queryKey?: string
    /** True while the collection has no data yet, so a deep-linked record can open its pane early. */
    isLoading?: boolean
}

/**
 * Keeps the selected record in the URL without disturbing the list. `select` and
 * `close` keep a stable identity across selection changes, so memoised rows are
 * not re-rendered every time the pane opens or switches records.
 */
export function useListDetailSelection<Item extends { id: string }>(items: readonly Item[], { queryKey = 'selected', isLoading = false }: ListDetailSelectionOptions = {}) {
    const [searchParams, setSearchParams] = useSearchParams()
    // React Router recreates `setSearchParams` whenever the URL changes; callers get stable actions instead.
    const latest = useRef({ searchParams, setSearchParams })
    const selectedId = searchParams.get(queryKey)
    const selectedItem = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId])
    const isPending = selectedId !== null && selectedItem === null && isLoading

    useLayoutEffect(() => {
        latest.current = { searchParams, setSearchParams }
    }, [searchParams, setSearchParams])

    const close = useCallback(() => {
        const current = latest.current
        if (!current.searchParams.has(queryKey)) return
        const nextSearchParams = new URLSearchParams(current.searchParams)
        nextSearchParams.delete(queryKey)
        current.setSearchParams(nextSearchParams, { replace: true })
    }, [queryKey])

    const select = useCallback((item: Item) => {
        const current = latest.current
        const nextSearchParams = new URLSearchParams(current.searchParams)
        nextSearchParams.set(queryKey, item.id)
        current.setSearchParams(nextSearchParams)
    }, [queryKey])

    return {
        state: { isOpen: selectedItem !== null || isPending, isPending, selectedId, selectedItem },
        actions: { close, select },
    }
}
