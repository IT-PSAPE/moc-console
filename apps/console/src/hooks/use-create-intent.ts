import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'

const createIntentParam = 'create'

type CreateIntentHandlers = Record<string, (() => void) | undefined>

/**
 * Lets a link open a page's create dialog: `?create=<intent>` runs the matching
 * handler once, then removes the parameter. A handler is left undefined when the
 * member may not create, so the link only lands on the page. Waits for `isReady`.
 */
export function useCreateIntent(handlers: CreateIntentHandlers, isReady = true) {
    const [searchParams, setSearchParams] = useSearchParams()
    const intent = searchParams.get(createIntentParam)
    const handler = intent ? handlers[intent] : undefined

    useEffect(() => {
        if (!intent || !isReady) return
        handler?.()
        const nextSearchParams = new URLSearchParams(searchParams)
        nextSearchParams.delete(createIntentParam)
        setSearchParams(nextSearchParams, { replace: true })
    }, [handler, intent, isReady, searchParams, setSearchParams])
}
