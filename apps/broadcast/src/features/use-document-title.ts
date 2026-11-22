import { useEffect } from "react"

/** Names the tab after the page while it is mounted, then puts the previous title back. A null title leaves it alone. */
export function useDocumentTitle(title: string | null): void {
  useEffect(() => {
    if (!title) return
    const previousTitle = document.title
    document.title = title
    return () => { document.title = previousTitle }
  }, [title])
}
