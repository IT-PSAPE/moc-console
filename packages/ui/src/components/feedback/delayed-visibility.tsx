import type { ReactNode } from 'react'
import { useDelayedVisibility } from '../../hooks/use-delayed-visibility'

type DelayedVisibilityProps = { delay?: number; children: ReactNode }

/** Mounts its children only after the delay, so a short wait shows nothing at all. */
export function DelayedVisibility({ delay, children }: DelayedVisibilityProps) {
    return useDelayedVisibility(delay) ? children : null
}
