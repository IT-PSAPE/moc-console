import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

const listeners = new Set<() => void>()
let pendingCount = 0

function change(step: number): void {
    pendingCount += step
    listeners.forEach((listener) => listener())
}

/** `lazy` for screens. React asks for the code only when someone goes there, so this also knows when they are waiting for it. */
export function lazyRoute(load: () => Promise<{ default: ComponentType }>): LazyExoticComponent<ComponentType> {
    return lazy(async () => {
        // React calls this while rendering, when other components may not be updated yet.
        await Promise.resolve()
        change(1)
        try {
            return await load()
        } finally {
            change(-1)
        }
    })
}

export function subscribeToRouteLoading(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

export function isRouteLoading(): boolean {
    return pendingCount > 0
}
