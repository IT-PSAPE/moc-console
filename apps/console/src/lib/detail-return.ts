export function resolveDetailReturn(state: unknown, fallbackHref: string): string {
    if (!state || typeof state !== 'object' || !('returnTo' in state)) return fallbackHref
    return resolveRelativeAppPath(state.returnTo) ?? fallbackHref
}

export function resolveRelativeAppPath(value: unknown): string | null {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return null
    const pathname = value.split(/[?#]/, 1)[0]
    if (pathname.includes('\\') || pathname !== pathname.trim() || pathname.includes('\t') || pathname.includes('\n') || pathname.includes('\r')) return null
    return value
}
