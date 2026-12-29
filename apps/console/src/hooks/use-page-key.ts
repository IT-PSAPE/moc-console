import { useLocation, useMatches } from 'react-router-dom'

/** Names the page on screen. A panel at its own address, such as a new message over the message list, belongs to the page under it. */
export function usePageKey(): string {
    const { pathname } = useLocation()
    const page = useMatches().find((match) => match.pathname !== '/')
    return page?.pathname ?? pathname
}
