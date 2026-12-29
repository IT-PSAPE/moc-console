// Longer than any entrance sequence in motion.css, so no row is cut short.
const entranceMs = 900

/**
 * Ref callback that marks a container with `data-entering` while its first
 * children arrive. Rows added afterwards, by a search or a filter, appear at
 * once instead of replaying the entrance on every keystroke.
 */
export function markEntrance(element: HTMLElement | null): (() => void) | undefined {
    if (!element) return
    element.dataset.entering = ''
    const timeout = window.setTimeout(() => { delete element.dataset.entering }, entranceMs)
    return () => window.clearTimeout(timeout)
}
