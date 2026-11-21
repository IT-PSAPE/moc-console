import { useState, type MouseEvent } from 'react'
import { useLocation } from 'react-router-dom'

export function useMoreNavigation() {
    const { key } = useLocation()
    const [openAt, setOpenAt] = useState<string | null>(null)
    if (openAt !== null && openAt !== key) setOpenAt(null)

    function changeOpen(open: boolean): void {
        setOpenAt(open ? key : null)
    }

    function followLink(event: MouseEvent<HTMLElement>): void {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
        setOpenAt(null)
    }

    return { isOpen: openAt === key, changeOpen, followLink }
}
