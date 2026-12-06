import type { Icon } from '@moc/ui/icons'

/** Where a result goes. `phoneHref` replaces `href` on phones, where records open as full pages instead of a split pane. */
export type SearchTarget = { href: string; phoneHref?: string }

export type SearchResult = {
    id: string
    label: string
    detail: string
    icon: Icon
    /** Extra text the query can match without showing it, such as a tracking code or serial number. */
    keywords: string
    target: SearchTarget
}

export type SearchResultGroup = { value: string; items: SearchResult[] }
