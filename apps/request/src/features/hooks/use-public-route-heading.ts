import { useLayoutEffect, useRef } from 'react'

export const publicPortalTitle = 'PE Church Request Portal'

export function usePublicRouteHeading(title: string | null) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    if (!title) return
    const previousTitle = document.title
    document.title = title === publicPortalTitle ? title : `${title} | ${publicPortalTitle}`
    const heading = headingRef.current
    heading?.scrollIntoView({ block: 'nearest' })
    heading?.focus({ preventScroll: true })
    return () => { document.title = previousTitle }
  }, [title])

  return headingRef
}
